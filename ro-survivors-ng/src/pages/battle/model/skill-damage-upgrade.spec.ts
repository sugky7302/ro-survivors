import { describe, expect, it } from 'vitest';

import { DMG_UPGRADE_BY_RARITY } from './battle-constants';
import { ACTIVE_SKILL_SPECS } from './data/skill-specs.data';
import { createRuntimeSkillSlot, rollSkillUpgrade } from './skill-executor';

describe('技能傷害升級級距（使用者指定 +10／+20／+30／+45／+60%）', () => {
  it('級距常數依稀有度遞增', () => {
    expect(DMG_UPGRADE_BY_RARITY).toEqual([0.1, 0.2, 0.3, 0.45, 0.6]);
  });

  it('每個稀有度骰出的傷害升級使用對應級距', () => {
    const id = Object.keys(ACTIVE_SKILL_SPECS).find((key) => {
      const aspects = ACTIVE_SKILL_SPECS[key]!.aspects;
      return aspects.length === 1 && aspects[0] === 'dmg';
    }) ?? 'firebolt';
    for (let rarity = 0; rarity < DMG_UPGRADE_BY_RARITY.length; rarity++) {
      const slot = createRuntimeSkillSlot(id, false);
      const up = rollSkillUpgrade(slot, rarity, () => 0);
      if (up?.aspect !== 'dmg') continue;
      expect(up.amount).toBeCloseTo(DMG_UPGRADE_BY_RARITY[rarity]!, 6);
    }
  });

  it('只要骰到傷害維度，金額就落在五個級距之一', () => {
    const slot = createRuntimeSkillSlot('firebolt', false);
    let seen = 0;
    for (let i = 0; i < 40; i++) {
      const rarity = i % 5;
      const up = rollSkillUpgrade(slot, rarity, () => (i % 8) / 8);
      if (up?.aspect !== 'dmg') continue;
      seen++;
      expect(up.amount).toBeCloseTo(DMG_UPGRADE_BY_RARITY[rarity]!, 6);
    }
    expect(seen).toBeGreaterThan(0);
  });
});
