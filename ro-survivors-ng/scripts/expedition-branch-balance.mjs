import assert from 'node:assert/strict';
import { sample } from './simulate-expedition.mjs';

const [, , job, group, part = '0', count = '1'] = process.argv;
const index = Number(part);
const shards = Number(count);
assert.ok(Number.isInteger(index) && Number.isInteger(shards) && index >= 0 && index < shards);
assert.ok(['soul_linker', 'blacksmith'].includes(job));
assert.ok(['main', 'validation'].includes(group));
const seeds = group === 'main' ? [42, 43, 44, 45, 46, 71, 82, 93] : [105, 116, 127];
let cursor = 0;
// 同組前後只切換分支倍率，保留職業倍率，避免與第一輪的通用首領基準混淆。
for (const spec of [0, 1, 2]) {
  for (const growthLevel of [70, 99]) {
    for (const seed of seeds) {
      if (cursor++ % shards !== index) continue;
      const input = { job, spec, growthLevel, seed };
      for (const legacyBranch of [true, false]) {
        const { outcome, elapsedMs, bossTrace, kills, level } = sample({
          ...input, legacyBranch, strategy: 'mixed', steer: true, armor: true, tier: 2,
          difficulty: 'normal', traceBoss: { skills: true },
        });
        assert.ok(bossTrace && (outcome === 'victory') === (bossTrace.fight?.remaining === 0));
        console.log(JSON.stringify({ ...input, group, legacyBranch, outcome, elapsedMs, kills, level, ...bossTrace }));
      }
    }
  }
}
