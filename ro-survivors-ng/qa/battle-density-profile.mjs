import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { performance } from 'node:perf_hooks';
import { loadRuntime, runMode } from '../scripts/battle-arena-baseline.mjs';

const api = loadRuntime();
const mode = { stageId: 'mvp_arena', seed: 40702, ticks: 300 };

/** 在相同範圍均勻增加怪物密度，維持弓箭手比例並避免怪物過早死亡。 */
function measure(count) {
  const samples = [];
  const enemies = [];
  let projectiles = 0;
  const runtime = {
    ...api,
    /** 只擴充測試角色與開局怪物。計時區間保留正式模擬器的步進。 */
    startExpedition(config, ...args) {
      const stats = { ...config.character.stats, vit: 100000 };
      const run = api.startExpedition({ ...config, character: { ...config.character, stats } }, ...args);
      const { simulator: sim } = run;
      const step = sim.step.bind(sim);
      for (let i = 0; i < count; i++) {
        const angle = i * Math.PI * (3 - Math.sqrt(5));
        const radius = 110 + 230 * Math.sqrt((i + .5) / count);
        sim.spawnTestMonster({
          defId: i % 3 ? 'poring' : 'orc_archer', hp: 100000,
          x: 1200 + radius * Math.cos(angle), y: 1200 + radius * Math.sin(angle),
        });
      }
      sim.step = (ms, input) => {
        const start = performance.now();
        const state = step(ms, input);
        samples.push(performance.now() - start);
        enemies.push(state.monsters.length);
        projectiles = Math.max(projectiles, state.projectiles.length);
        return state;
      };
      return run;
    },
  };
  const result = runMode(runtime, mode);
  assert.equal(samples.length, mode.ticks);
  assert.ok(Math.min(...enemies) >= count);
  samples.sort((a, b) => a - b);
  /** 依實際取樣步數選出指定百分位的耗時。 */
  const percentile = (p) => samples[Math.ceil(p * samples.length) - 1];
  return { ...result, minEnemies: Math.min(...enemies), maxEnemies: Math.max(...enemies),
    projectiles, p50: percentile(.5), p95: percentile(.95), p99: percentile(.99),
    overFrame: samples.filter(ms => ms > 1000 / 60).length };
}

// 指定舊版樣本時，另核對跨版本行為。單次預熱只足以檢查同一版本的穩定性。
const baseline = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], 'utf8')) : undefined;
if (baseline) assert.deepEqual(mode, baseline.mode);
const scenarios = [];
for (const count of [75, 375, 750, 1500]) {
  const warmup = measure(count);
  if (baseline) {
    const previous = baseline.scenarios.find(entry => entry.count === count)?.runs[0];
    assert.ok(previous, '缺少密度基準 ' + count);
    for (const key of ['eventSha256', 'snapshotSha256', 'projectiles', 'minEnemies', 'maxEnemies']) {
      assert.equal(warmup[key], previous[key], count + ' 隻怪物的 ' + key + ' 不符');
    }
  }
  const runs = Array.from({ length: 3 }, () => measure(count));
  for (const run of runs) {
    assert.equal(run.eventSha256, warmup.eventSha256);
    assert.equal(run.snapshotSha256, warmup.snapshotSha256);
  }
  console.error(count, runs.map(r => [r.p95, r.overFrame, r.elapsedMs]));
  scenarios.push({ count, runs });
}
console.log(JSON.stringify({ cpu: cpus()[0].model, node: process.version, mode, scenarios }, null, 2));
