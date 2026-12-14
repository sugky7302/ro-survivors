import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { cpus } from 'node:os';
import path from 'node:path';
import { createStaticModuleLoader } from '../scripts/load-static-module.mjs';
import { loadRuntime, runMode } from '../scripts/battle-arena-baseline.mjs';
import fixtures from '../scripts/battle-arena-baseline.json' with { type: 'json' };

const root = path.resolve(import.meta.dirname, '..');
const { GameLoop } = createStaticModuleLoader(root)('src/web/adapters/game-session/game-loop.ts');
const api = loadRuntime();

/** 用可重現的時間戳記錄每幀應執行的步數，避免把主機排程延遲算進遊戲時間。 */
function frameSchedule(hz, ticks) {
  let count = 0;
  const groups = [];
  const loop = new GameLoop({
    requestFrame: () => 1,
    cancelFrame: () => {},
    onUpdate: () => count++,
  });
  loop.start();
  try {
    loop.advance(0);
    for (let frame = 1; frame <= ticks * hz / 60; frame++) {
      const before = count;
      loop.advance(frame * 1000 / hz);
      groups.push(count - before);
    }
    assert.equal(count, ticks);
    loop.pause();
    loop.advance(120000);
    loop.resume();
    loop.advance(121000);
    assert.equal(count, ticks, '恢復時不追算背景時間');
    loop.advance(122000);
    assert.equal(count, ticks + 10, '長幀最多補十步');
    return groups;
  } finally {
    loop.stop();
  }
}

/** 量測固定輸入的模擬步耗時。每幀結尾額外讀取一次畫面，事件仍按模擬步核對。 */
function measure(mode, hz) {
  const frames = frameSchedule(hz, mode.ticks);
  let frame = 0;
  let remaining = 0;
  const samples = [];
  const runtime = {
    ...api,
    /** 每次建立獨立樣本，只包裝本次模擬器的固定步進。 */
    startExpedition(...args) {
      const run = api.startExpedition(...args);
      const { simulator } = run;
      const step = simulator.step.bind(simulator);
      // 讀取畫面的頻率由合成時間戳控制。計時區間只涵蓋遊戲步進。
      simulator.step = (ms, input) => {
        while (!remaining) {
          assert.ok(frame < frames.length);
          remaining = frames[frame++];
          if (!remaining) simulator.getState();
        }
        const start = performance.now();
        const state = step(ms, input);
        samples.push(performance.now() - start);
        if (--remaining === 0) simulator.getState();
        return state;
      };
      return run;
    },
  };
  const result = runMode(runtime, mode);
  assert.equal(samples.length, mode.ticks);
  assert.equal(remaining, 0);
  const expected = fixtures.expected[mode.stageId];
  assert.equal(result.eventSha256, expected.eventSha256);
  assert.equal(result.snapshotSha256, expected.snapshotSha256);
  const sorted = samples.toSorted((a, b) => a - b);
  /** 用最接近且不低於目標百分比的樣本表示尾端耗時。 */
  const percentile = (p) => sorted[Math.ceil(p * sorted.length) - 1];
  return { hz, ...mode, frames: frame, p50: percentile(.5), p95: percentile(.95), p99: percentile(.99) };
}

const runs = [];
for (const mode of fixtures.modes) {
  measure(mode, 60);
  for (let trial = 1; trial <= 3; trial++) {
    for (const hz of [30, 60, 120]) runs.push({ trial, ...measure(mode, hz) });
  }
}
console.log(JSON.stringify({ cpu: cpus()[0].model, node: process.version, unit: 'ms', runs }, null, 2));
