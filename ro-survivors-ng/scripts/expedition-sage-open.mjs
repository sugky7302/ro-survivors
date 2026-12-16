import assert from 'node:assert/strict';
import { sample, sampleTalents } from './simulate-expedition.mjs';

const [part = 0, shards = 1] = process.argv.slice(2).map(Number);
assert.ok(Number.isInteger(part) && Number.isInteger(shards) && part >= 0 && part < shards);
const cores = ['volcano', 'earth_spike', 'hindsight'];
let cursor = 0;
// 相同核心和種子各測兩種配點。兩組都開放全職業技能池，不在角色上指定專精。
for (const seed of [42, 43, 44, 45, 46]) {
  for (const [index, coreSkill] of cores.entries()) {
    for (const growthLevel of [70, 40, 99]) {
      for (const variant of ['normal', 'dodge', ...(growthLevel === 70 ? ['single'] : [])]) {
        for (const allocation of ['focused', 'mixed']) {
          if (cursor++ % shards !== part) continue;
          const spec = allocation === 'focused' ? index : undefined;
          const talents = sampleTalents('sage', spec);
          assert.equal(Object.values(talents).reduce((a, b) => a + b, 0), 10);
          const input = { job: 'sage', coreSkill, seed, growthLevel };
          const { outcome, elapsedMs, bossTrace, kills, level, choices, pickedTalents } = sample({
            ...input, spec, strategy: variant === 'single' ? 'single' : 'mixed',
            bossMovement: variant === 'normal' ? undefined : 'dodge',
            steer: true, armor: true, tier: 2, difficulty: 'normal', traceBoss: { skills: true },
          });
          assert.ok(bossTrace && (outcome === 'victory') === (bossTrace.fight?.remaining === 0));
          console.log(JSON.stringify({ ...input, allocation, variant, outcome, elapsedMs, kills, level,
            talents, pickedTalents, choices, ...bossTrace }));
        }
      }
    }
  }
}
