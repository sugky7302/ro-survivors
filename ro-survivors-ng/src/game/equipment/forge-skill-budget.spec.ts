import { describe, expect, it } from 'vitest';
import { ForgeSkillEffectKind } from './forge-skill-effect';
import { RUNE_WORDS } from './runes.catalog';
import { ACTIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import { SkillTag } from '../skills/skill.constants';
import {
  canForgeAddProjectile, canForgeAdjustCooldown, canForgeAdjustRadius,
  forgeDamageFactor, forgeProjectileCounts, forgeSkillEffects,
} from './forge-skill-budget';

describe('新制技能預算', () => {
  it('以實際元素比對，且混合條件全部相符才加一次', () => {
    const effects = [{
      stat: ForgeSkillEffectKind.Element, value: 0.12, skill: SkillTag.Fire,
      tags: [SkillTag.Fire, SkillTag.Magic],
    }];
    const lightning = ACTIVE_SKILL_SPECS['lightning']!;
    expect(forgeSkillEffects(effects, lightning, SkillTag.Wind).damage).toBe(0);
    expect(forgeSkillEffects(effects, lightning, SkillTag.Fire).damage).toBeCloseTo(0.12);
    expect(forgeSkillEffects(effects, ACTIVE_SKILL_SPECS['bash']!, SkillTag.Fire).damage).toBe(0);
  });

  it('治療與召喚用途分流，並驗證冷卻、實際半徑與發數資格', () => {
    const effects = [
      { stat: ForgeSkillEffectKind.Healing, value: 0.08 },
      { stat: ForgeSkillEffectKind.Summon, value: 0.16 },
    ];
    expect(forgeSkillEffects(effects, ACTIVE_SKILL_SPECS['heal']!, SkillTag.Holy)).toMatchObject({ healing: 0.08, damage: 0 });
    expect(forgeSkillEffects(effects, ACTIVE_SKILL_SPECS['summon_flora']!, SkillTag.Neutral)).toMatchObject({ healing: 0, damage: 0.16 });
    expect(canForgeAdjustCooldown(ACTIVE_SKILL_SPECS['heal']!)).toBe(true);
    expect(canForgeAdjustCooldown(ACTIVE_SKILL_SPECS['atk_bow']!)).toBe(false);
    expect(canForgeAdjustRadius(ACTIVE_SKILL_SPECS['storm_gust']!)).toBe(true);
    expect(canForgeAddProjectile(ACTIVE_SKILL_SPECS['arrow_repel']!)).toBe(true);
    expect(canForgeAddProjectile(ACTIVE_SKILL_SPECS['shuriken']!)).toBe(true);
    expect(canForgeAddProjectile(ACTIVE_SKILL_SPECS['lightning']!)).toBe(false);
    expect(canForgeAddProjectile(ACTIVE_SKILL_SPECS['spear_boomerang']!)).toBe(false);
  });

  it('先保留天賦基準及卡片發數，再限制裝備與總預算', () => {
    expect(forgeDamageFactor(0.2, 1, 0)).toBeCloseTo(1.62);
    expect(forgeDamageFactor(0.2, 1, 9)).toBe(3);
    expect(forgeProjectileCounts(2, 2, 3)).toEqual({ native: 2, total: 3 });
    expect(forgeProjectileCounts(2, 6, 2)).toEqual({ native: 6, total: 6 });
    expect(forgeProjectileCounts(2, 4, 1, 4)).toEqual({ native: 4, total: 4 });
  });
});

describe('符文的技能效果', () => {
  it('星瀾只縮減可調半徑的範圍技能冷卻', () => {
    const effects = RUNE_WORDS.find(({ id }) => id === 'starTide')!.effects.skills!;
    expect(forgeSkillEffects(effects, ACTIVE_SKILL_SPECS['storm_gust']!, SkillTag.Water)).toMatchObject({ area: 0.12, cd: 0.04 });
    expect(forgeSkillEffects(effects, ACTIVE_SKILL_SPECS['firebolt']!, SkillTag.Fire)).toMatchObject({ area: 0, cd: 0 });
  });

  it('疾風翎只增加已指派的主投射物，霜界只提高可調半徑的水屬性技能', () => {
    const effect = { stat: ForgeSkillEffectKind.Projectile, skill: 'arrow_repel', value: 1 };
    expect(forgeSkillEffects([effect], ACTIVE_SKILL_SPECS['arrow_repel']!, SkillTag.Neutral).count).toBe(1);
    expect(forgeSkillEffects([effect], ACTIVE_SKILL_SPECS['shuriken']!, SkillTag.Neutral).count).toBe(0);
    expect(forgeSkillEffects([{ ...effect, skill: 'lightning' }], ACTIVE_SKILL_SPECS['lightning']!, SkillTag.Wind).count).toBe(0);
    const radius = { stat: ForgeSkillEffectKind.Area, tags: [SkillTag.Water], value: 0.1 };
    const storm = ACTIVE_SKILL_SPECS['storm_gust']!;
    expect(forgeSkillEffects([radius], storm, SkillTag.Water).area).toBe(0.1);
    expect(forgeSkillEffects([radius], storm, SkillTag.Fire).area).toBe(0);
    expect(forgeSkillEffects([radius], ACTIVE_SKILL_SPECS['bash']!, SkillTag.Water).area).toBe(0);
  });
});
