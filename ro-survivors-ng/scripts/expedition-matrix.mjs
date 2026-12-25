import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { jobs, sample } from './simulate-expedition.mjs';

/** 建立固定順序的候選，單一變數對照採同種子、同成本、同裝備。 */
function candidates() {
  const list = [];
  for (let seed = 1; seed <= 20; seed++) {
    const common = { seed, job: 'hunter', spec: 0, tier: 2, difficulty: 'normal', strategy: 'basic' };
    for (const stat of [null, 'str', 'agi', 'vit', 'int', 'dex', 'luk']) list.push({ ...common, stat, group: 'stats' });
    for (const strategy of ['single', 'mixed']) list.push({ ...common, strategy, group: 'focus' });
    for (const elixir of ['greed', 'luck', 'exploration', 'exalted']) {
      list.push({ ...common, elixir: 'elixir_' + elixir, group: 'elixir' });
    }
    for (const job of jobs) {
      for (const [spec, strategy] of ['single', 'mixed', 'basic'].entries()) {
        for (const tier of [0, 1, 2, 3]) {
          for (const difficulty of ['normal', 'nightmare', 'hell1', 'hell4']) {
            list.push({ group: 'matrix', seed, job, spec, strategy, tier, difficulty });
          }
        }
      }
    }
  }
  return list;
}

if (isMainThread) {
  const list = candidates();
  const version = JSON.parse(readFileSync(new URL('../dist/ro-survivors-ng/browser/build-info.json', import.meta.url), 'utf8'));
  const hash = createHash('sha256');
  for (const file of ['./simulate-expedition.mjs', './expedition-matrix.mjs', '../src/game/testing/expedition-simulation.ts',
    '../src/game/skills/skill-executor.ts', '../src/game/skills/skill-modifiers.ts',
    '../src/game/modes/expedition/expedition-config.ts']) {
    hash.update(readFileSync(new URL(file, import.meta.url)));
  }
  const digest = hash.digest('hex');
  console.error(JSON.stringify({ version, digest, count: list.length }));
  let cursor = 0;
  let completed = 0;
  // 每個工作執行緒只持有一場獨立戰鬥。主執行緒逐場輸出索引，分析時按索引排序。
  for (let i = 0; i < Math.min(6, Math.max(1, availableParallelism() - 2)); i++) {
    const worker = new Worker(new URL(import.meta.url));
    worker.on('message', row => {
      if (row) {
        console.log(JSON.stringify(row));
        if (++completed % 100 === 0) console.error(completed, new Date().toISOString());
      }
      if (cursor < list.length) worker.postMessage({ index: cursor, input: list[cursor++] });
      else worker.postMessage(null);
    });
  }
} else {
  parentPort.on('message', task => {
    if (!task) return parentPort.close();
    // group 只供彙整分組，不是模擬選項。
    const { group, ...options } = task.input;
    const result = sample(options);
    parentPort.postMessage({ ...task, result });
  });
  parentPort.postMessage(null);
}
