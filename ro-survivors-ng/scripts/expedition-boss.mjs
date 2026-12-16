import { jobs, sample } from './simulate-expedition.mjs';
import assert from 'node:assert/strict';

const [index = 0, shards = 1] = process.argv.slice(2).map(Number);
assert.ok(Number.isInteger(index) && Number.isInteger(shards) && index >= 0 && index < shards);
const priority = ['star_gladiator', 'wizard', 'alchemist'];
let n = 0;
for (const job of [...priority, ...jobs.filter(id => !priority.includes(id))]) {
  const deep = priority.includes(job);
  for (const spec of deep ? [0, 1, 2] : [0]) {
    for (const seed of deep ? [42, 43, 44, 45, 46] : [42, 43, 44]) {
      for (const growthLevel of deep ? [40, 70, 99] : [99]) {
        for (const focusBoss of deep && growthLevel === 99 ? [false, true] : [false]) {
          if (n++ % shards !== index) continue;
          const input = { job, spec, seed, growthLevel, focusBoss };
          const { outcome, elapsedMs, dps, bossTrace, level, kills } = sample({
            ...input, legacyMvp: process.argv.includes('--legacy-mvp'), strategy: 'mixed', steer: true, armor: true, tier: 2, difficulty: 'normal', traceBoss: true,
          });
          assert.ok(bossTrace && (outcome === 'victory') === (bossTrace.fight?.remaining === 0));
          console.log(JSON.stringify({ ...input, outcome, elapsedMs, dps, level, kills, ...bossTrace }));
        }
      }
    }
  }
}
