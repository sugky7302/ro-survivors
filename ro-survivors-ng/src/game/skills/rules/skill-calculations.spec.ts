import { describe, expect, it } from 'vitest';
import { ACTIVE_SKILL_SPECS } from '../skill-specs.catalog';
import { resolveSkillZoneCenter } from './skill-area';
import { getSkillCountCardsRemaining, rollSkillUpgrade } from './skill-upgrade-roll';
import { getEffectVal, mergeSkillHitFlags, skillBaseCastTime } from './skill-values';

describe('戰場技能純計算', () => {

  it('依施放原點排列火牆與地面技能', () => {
    const origin = { x: 0, y: 0 };
    const target = { x: 100, y: 0 };
    expect(resolveSkillZoneCenter('fire_wall', 2, target, 70, 3, 1, origin)).toEqual(target);
    const side = resolveSkillZoneCenter('fire_wall', 2, target, 70, 3, 2, origin);
    expect(side.x).toBe(100);
    expect(side.y).toBeCloseTo(91.8);
    expect(resolveSkillZoneCenter('caltrops', 1, target, 70, 1, 0, origin)).toBe(target);
    expect(resolveSkillZoneCenter('fire_pillar', 1, target, 70, 2, 0, origin)).toEqual({ x: 145.5, y: 0 });
  });

  it('用相同技能規格計算詠唱、命中旗標及升級上限', () => {
    const spec = ACTIVE_SKILL_SPECS['shield_bash']!;
    expect(skillBaseCastTime(ACTIVE_SKILL_SPECS['fire_wall']!)).toBe(2);
    expect(getEffectVal(spec, 'missing-effect', 2, 7)).toBe(7);
    expect(mergeSkillHitFlags({ burn: 0.25, deepFreezeChance: 0.1 }, { burn: 0.25, freezeOnly: true }, { freezeOnly: false }))
      .toEqual({ burn: 0.5, deepFreezeChance: 0.1, freezeOnly: false });
    const mods = { dmg: 0, cd: 0, area: 0, reach: 0, count: 0, targets: 0, pierce: 0, speed: 0, duration: 0, effect: 0 };
    expect(getSkillCountCardsRemaining({ id: spec.id, mods })).toBe(2);
    expect(getSkillCountCardsRemaining({ id: spec.id, mods: { ...mods, count: 2 } })).toBe(0);
    expect(rollSkillUpgrade({ id: spec.id, mods }, 0, () => 0)).toMatchObject({ aspect: 'dmg', rarity: 0 });
  });
});
