import assert from 'node:assert/strict';
import { cpus } from 'node:os';
import { performance, PerformanceObserver } from 'node:perf_hooks';
import { setImmediate } from 'node:timers/promises';
import { getHeapStatistics } from 'node:v8';
import { loadRuntime, runMode } from '../scripts/battle-arena-baseline.mjs';
import fixtures from '../scripts/battle-arena-baseline.json' with { type: 'json' };

const api = loadRuntime();
const baseline = fixtures.modes.find(({ stageId }) => stageId === 'mvp_arena');
const dense = { ...baseline, ticks: 1200 };
const denseReference = {
  eventSha256: 'e17bb2a0cc4116f1f21ad93010595e9cbfed6ce10ec59f82f9638b628bd239a3',
  snapshotSha256: '54b37ccd11e0f39e80609c6275956512be0e647930c61e488338827b133e6f85',
};

/** 以測試介面建立兩圈怪物，讓弓箭手、暴擊和掉落物同時出現。 */
function addArchers(sim) {
  for (let i = 0; i < 40; i++) {
    const angle = i * 2 * Math.PI / 40;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    sim.spawnTestMonster({ defId: 'orc_archer', x: 1200 + 270 * dx, y: 1200 + 270 * dy, hp: 20000 });
    sim.spawnTestMonster({ defId: 'poring', x: 1200 + 120 * dx, y: 1200 + 120 * dy, hp: 1 });
  }
}

/** 量測同一局型的步進耗時與整局 V8 配置量。事件雜湊和快照也會占用記憶體。 */
async function measure(mode) {
  const reference = mode === dense ? denseReference : fixtures.expected[mode.stageId];
  const gc = [];
  const observer = new PerformanceObserver((list) => gc.push(...list.getEntries()));
  const steps = new Float64Array(mode.ticks);
  let tick = 0;
  let criticalHits = 0;
  let concurrentTicks = 0;
  const peaks = { monsters: 0, projectiles: 0, pickups: 0 };
  const runtime = {
    ...api,
    /** 只在本局包裝公開介面，維持原本消耗事件的順序與次數。 */
    startExpedition(config, ...args) {
      const character = config.character;
      const stats = { ...character.stats, luk: 300, vit: 100000 };
      const run = api.startExpedition(mode === dense ? { ...config, character: { ...character, stats } } : config, ...args);
      const { simulator: sim } = run;
      if (mode === dense) addArchers(sim);
      const step = sim.step.bind(sim);
      const drain = sim.drainEvents.bind(sim);
      sim.step = (ms, input) => {
        const start = performance.now();
        const state = step(ms, input);
        steps[tick++] = performance.now() - start;
        peaks.monsters = Math.max(peaks.monsters, state.monsters.length);
        peaks.projectiles = Math.max(peaks.projectiles, state.projectiles.length);
        peaks.pickups = Math.max(peaks.pickups, state.pickups.length);
        return state;
      };
      sim.drainEvents = () => {
        const events = drain();
        let critical = false;
        for (const event of events) {
          if (event.type === 'damage' && event.crit) {
            criticalHits++;
            critical = true;
          }
        }
        if (critical && tick > 0) {
          const state = sim.getState();
          if (state.monsters.length && state.projectiles.length && state.pickups.length) {
            concurrentTicks++;
          }
        }
        return events;
      };
      return run;
    },
  };
  observer.observe({ entryTypes: ['gc'] });
  try {
    const before = getHeapStatistics().total_allocated_bytes;
    assert.ok(Number.isFinite(before), '請使用提供 V8 累積配置量的 Node 版本。');
    const start = performance.now();
    const result = runMode(runtime, mode);
    const end = performance.now();
    const allocatedBytes = getHeapStatistics().total_allocated_bytes - before;
    // V8 在同步工作結束後才交付 GC 事件。排除離開量測區間後的回收。
    await setImmediate();
    await setImmediate();
    gc.push(...observer.takeRecords());
    const pauses = gc.filter((e) => e.startTime >= start && e.startTime < end)
      .map((e) => ({ kind: e.detail.kind, durationMs: e.duration }));
    assert.equal(tick, mode.ticks);
    assert.equal(result.eventSha256, reference.eventSha256);
    assert.equal(result.snapshotSha256, reference.snapshotSha256);
    steps.sort();
    /** 取累積步數達到指定比例的第一個樣本。 */
    const percentile = (p) => steps[Math.ceil(p * tick) - 1];
    return {
      ...result, peaks, criticalHits, concurrentTicks,
      stepMs: { p50: percentile(.5), p95: percentile(.95), p99: percentile(.99) },
      wallMs: end - start, allocatedBytes,
      bytesPerWallSecond: allocatedBytes * 1000 / (end - start),
      bytesPerGameSecond: allocatedBytes * 1000 / result.elapsedMs,
      gcMs: pauses.reduce((sum, entry) => sum + entry.durationMs, 0),
      gc: pauses,
    };
  } finally {
    observer.disconnect();
  }
}

const scenarios = [];
for (const mode of [baseline, dense]) {
  await measure(mode);
  const runs = [];
  for (let trial = 1; trial <= 3; trial++) runs.push({ trial, ...await measure(mode) });
  scenarios.push({ name: mode === dense ? 'archers' : 'baseline', mode, runs });
}
console.log(JSON.stringify({ node: process.version, cpu: cpus()[0].model, scenarios }, null, 2));
