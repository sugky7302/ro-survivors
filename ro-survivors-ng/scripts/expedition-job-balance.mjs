import assert from 'node:assert/strict';
import { sample } from './simulate-expedition.mjs';

// 每個分片只負責獨立場次。舊版對照僅適用原先沒有 MVP 專屬倍率的職業。
const [index = 0, shards = 1] = process.argv.slice(2, 4).map(Number);
assert.ok(Number.isInteger(index) && Number.isInteger(shards) && index >= 0 && index < shards);
const legacyMvp = process.argv.includes('--before');
// 驗證組在倍率定案後才執行，避免只對調整用的五個種子有效。
const validate = process.argv.includes('--validate');
const seeds = validate ? [71, 82, 93] : [42, 43, 44, 45, 46];
let cursor = 0;
for (const job of ['blacksmith', 'soul_linker', 'crusader']) {
  if (validate && job === 'crusader') continue;
  if (process.argv.includes('--smith') && job !== 'blacksmith') continue;
  for (const spec of [0, 1, 2]) {
    for (const seed of seeds) {
      for (const growthLevel of [70, 99]) {
        if (cursor++ % shards !== index) continue;
        const input = { job, spec, seed, growthLevel };
        for (const before of validate ? [true, false] : [legacyMvp]) {
          const { outcome, bossTrace, level, kills, elapsedMs } = sample({
            ...input, legacyMvp: before, strategy: 'mixed', steer: true, armor: true,
            tier: 2, difficulty: 'normal', traceBoss: true,
          });
          assert.ok(bossTrace && (outcome === 'victory') === (bossTrace.fight?.remaining === 0));
          console.log(JSON.stringify({ ...input, before, outcome, level, kills, elapsedMs, fight: bossTrace.fight }));
        }
      }
    }
  }
}
