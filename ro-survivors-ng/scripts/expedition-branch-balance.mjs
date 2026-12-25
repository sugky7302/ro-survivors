import assert from 'node:assert/strict';
import { sample } from './simulate-expedition.mjs';

const [, , job, group, part = '0', count = '1', ...rest] = process.argv;
assert.ok(!rest.length, '不支援的選項 ' + rest.join(' '));
const index = Number(part);
const shards = Number(count);
assert.ok(Number.isInteger(index) && Number.isInteger(shards) && index >= 0 && index < shards);
assert.ok(['soul_linker', 'blacksmith'].includes(job));
assert.ok(['main', 'validation'].includes(group));
const seeds = group === 'main' ? [42, 43, 44, 45, 46, 71, 82, 93] : [105, 116, 127];
let cursor = 0;
// 分支倍率目前沒有可切換的開關，每組輸入只跑一次現行規則。
for (const spec of [0, 1, 2]) {
  for (const growthLevel of [70, 99]) {
    for (const seed of seeds) {
      if (cursor++ % shards !== index) continue;
      const input = { job, spec, growthLevel, seed };
      const { outcome, elapsedMs, bossTrace, kills, level } = sample({
        ...input, strategy: 'mixed', steer: true, armor: true, tier: 2,
        difficulty: 'normal', traceBoss: { skills: true },
      });
      assert.ok(bossTrace && (outcome === 'victory') === (bossTrace.fight?.remaining === 0));
      console.log(JSON.stringify({ ...input, group, outcome, elapsedMs, kills, level, ...bossTrace }));
    }
  }
}
