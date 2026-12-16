import { computeSkillPower } from '../combat/damage-pipeline';
import { legacyExpedition } from '../testing/legacy-expedition';
import { DefaultBattleSimulator } from '../runtime/battle-simulator';
import { describe, expect, it } from 'vitest';
import { BASE_SKILL_TAGS, SKILL_DIMENSIONS, compileSkillTags, matchesSkillTags, runtimeSkillTags } from './expedition-skill';
import { skillLevelMultiplier } from './skill-level-curve.rules';
import { ACTIVE_SKILL_SPECS } from './skill-specs.catalog';

describe('出征技能', () => {
  it('六維標籤在兩個字組內唯一，所有招式都有一個元素', () => {
    const ids = Object.values(SKILL_DIMENSIONS).flat();
    expect(Object.keys(SKILL_DIMENSIONS)).toHaveLength(6);
    expect(ids.length).toBeLessThanOrEqual(64);
    expect(new Set(ids).size).toBe(ids.length);
    expect(() => compileSkillTags(['int', 'int'])).toThrow();
    for (const id of ids) {
      const single = compileSkillTags([id]);
      expect(ids.filter(other => matchesSkillTags(single, compileSkillTags([other])))).toEqual([id]);
    }
    expect(Object.keys(BASE_SKILL_TAGS)).toEqual(Object.keys(ACTIVE_SKILL_SPECS));
    for (const mask of Object.values(BASE_SKILL_TAGS)) {
      expect(SKILL_DIMENSIONS.element.filter(id => matchesSkillTags(mask, compileSkillTags([id])))).toHaveLength(1);
    }
  });

  it('火箭術與心靈震波依明示標籤編譯，轉屬不影響天賦前置', () => {
    expect(runtimeSkillTags('firebolt')).toEqual(compileSkillTags(['magic', 'fire', 'projectile', 'combo', 'burn', 'int', 'dex']));
    expect(runtimeSkillTags('advanced_soul_rend')).toEqual(compileSkillTags(['physical', 'magic', 'neutral', 'projectile', 'str', 'int']));
    expect(matchesSkillTags(runtimeSkillTags('heal'), compileSkillTags(['int']))).toBe(true);
    for (const id of ['summon_flora', 'shield_bash']) {
      expect(matchesSkillTags(runtimeSkillTags(id), compileSkillTags(['int']))).toBe(false);
    }
    const shadow = runtimeSkillTags('meteor_storm', { shadowApocalypse: true });
    expect(shadow).toEqual(compileSkillTags(['magic', 'dark', 'area', 'break', 'int']));
    expect(runtimeSkillTags('meteor_storm')).toEqual(compileSkillTags(['magic', 'fire', 'area', 'burn', 'int']));
    expect(Object.isFrozen(BASE_SKILL_TAGS['meteor_storm'])).toBe(true);
  });

  it.each([[1, 1], [5, 1.6], [10, 2.35], [101, 16]])('總等級 %i 線性成長', (level, multiplier) => {
    expect(skillLevelMultiplier(level)).toBeCloseTo(multiplier, 10);
    expect(skillLevelMultiplier(1, level - 1)).toBeCloseTo(multiplier, 10);
    expect(skillLevelMultiplier(0, level)).toBe(1);
  });
});

it('新制副素質按總值加成，不讀取攻速、生命或尋寶倍率', () => {
  const sim = new DefaultBattleSimulator();
  sim.init({ ...legacyExpedition().setup, stageId: 'prontera', talentGrowthRules: true });
  const derived = sim.derived;
  expect(derived.scalingStats).toEqual({ agi: sim.stats.agi, vit: sim.stats.vit, luk: sim.stats.luk });
  for (const [id, stat] of [['shuriken', 'agi'], ['shield_bash', 'vit'], ['advanced_falcon_assault', 'luk']] as const) {
    expect(matchesSkillTags(runtimeSkillTags(id), compileSkillTags([stat]))).toBe(true);
    const spec = ACTIVE_SKILL_SPECS[id];
    const base = computeSkillPower(spec, { ...derived, scalingStats: undefined });
    const scalingStats = { agi: 0, vit: 0, luk: 0, [stat]: 100 };
    expect(computeSkillPower(spec, { ...derived, scalingStats })).toBeCloseTo(base * 1.5);
  }
});
