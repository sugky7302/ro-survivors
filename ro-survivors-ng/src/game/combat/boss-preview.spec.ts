import { expect, it } from 'vitest';
import { BOSS_SKILL_MULTIPLIERS, BOSS_SPECIAL_MULTIPLIERS } from '../skills/boss-skill-multipliers.constants';
import { BOSS_POISON_MULT, BOSS_SKILL_DAMAGE_SCALE } from './battle-constants';

it('圖鑑採用戰鬥的首領技能與中毒倍率', () => {
  expect(BOSS_SPECIAL_MULTIPLIERS.poison).toBe(BOSS_POISON_MULT);
  expect(BOSS_SKILL_MULTIPLIERS).toEqual(BOSS_SKILL_DAMAGE_SCALE);
});
