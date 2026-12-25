import assert from 'node:assert/strict';
import { sample } from './simulate-expedition.mjs';

const growth = process.argv.includes('--growth');
const levels = growth ? [70, 75, 80, 85, 90, 95, 99] : [70, 99];
const [index = 0, shards = 1] = process.argv.slice(2).filter(arg => arg !== '--growth').map(Number);
assert.ok(Number.isInteger(index) && Number.isInteger(shards) && index >= 0 && index < shards);
const branches = [['warmth_sun', 'solar_burst'], ['full_moon_kick', 'new_moon_kick'], ['falling_star', 'union']];
let n = 0;
for (const spec of [0, 1, 2]) {
  const variants = growth ? ['fixed', 'mixed'] : ['before', 'after', ...(spec === 1 ? [] : ['mixed'])];
  const ids = ['tornado_kick', 'heel_drop', 'counter_kick', ...branches[spec]];
  for (const seed of [42, 43, 44, 45, 46]) {
    for (const growthLevel of levels) {
      for (const variant of variants) {
        if (n++ % shards !== index) continue;
        const fixedSkills = variant === 'mixed' ? undefined : { ids, level: 5 };
        const input = { job: 'star_gladiator', growthLevel, spec, seed, bossMovement: 'dodge', variant };
        // variant 只標記輸出的對照組，不是模擬選項。
        const { variant: _, ...options } = input;
        const { outcome, bossTrace, level, kills } = sample({
          ...options, fixedSkills, legacyStar: variant === 'before', strategy: 'mixed',
          steer: true, armor: true, tier: 2, difficulty: 'normal', traceBoss: { skills: true },
        });
        assert.ok(bossTrace && (outcome === 'victory') === (bossTrace.fight?.remaining === 0));
        if (fixedSkills && bossTrace.fight) {
          assert.deepEqual(Object.keys(bossTrace.breakdown).sort(), ['atk_knuckle', ...ids].sort());
          for (const skill of Object.values(bossTrace.breakdown)) assert.equal(skill.runLevel, fixedSkills.level);
        }
        console.log(JSON.stringify({ ...input, outcome, level, kills, ...bossTrace }));
      }
    }
  }
}
