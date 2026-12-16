import assert from 'node:assert/strict';
import { sample } from './simulate-expedition.mjs';

const details = process.argv.includes('--skills');
const [index = 0, shards = 1] = process.argv.slice(2).filter(arg => arg !== '--skills').map(Number);
assert.ok(Number.isInteger(index) && Number.isInteger(shards) && index >= 0 && index < shards);
let n = 0;
for (const spec of [0, 1, 2]) {
  for (const seed of [42, 43, 44, 45, 46]) {
    for (const growthLevel of [70, 99]) {
      if (n++ % shards !== index) continue;
      for (const bossMovement of ['orbit', 'dodge']) {
        const input = { job: 'star_gladiator', spec, seed, growthLevel, bossMovement };
        const { outcome, elapsedMs, dps, bossTrace, level, kills } = sample({
          ...input, strategy: 'mixed', steer: true, armor: true, tier: 2, difficulty: 'normal', traceBoss: details ? { skills: true } : true,
        });
        assert.ok(bossTrace?.fight && (outcome === 'victory') === (bossTrace.fight.remaining === 0));
        console.log(JSON.stringify({ ...input, outcome, elapsedMs, dps, level, kills, ...bossTrace }));
      }
    }
  }
}
