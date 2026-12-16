import { describe, expect, it } from 'vitest';
import { rollTieredSlotAffixes } from './affix-slots.rules';
import { gearSkillDamageCandidates, gearSkillDamageTargets, rollSkillDamageAffixValue } from './skill-damage-affix.rules';
import { EQUIPMENT_CATALOG } from './equipment.catalog';
import { getBaseJob } from '../jobs/jobs.rules';
import { RarityIndex } from '../items/item-identifiers';
import { ACTIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';

/** 固定序列亂數，供精確驗證抽籤位置。 */
function sequence(values: readonly number[]): () => number {
  let index = 0;
  return () => values[index++ % values.length]!;
}

/** 找出限定單一二轉職業的裝備。 */
function secondJobItem() {
  return Object.values(EQUIPMENT_CATALOG).find((item) =>
    item.jobs?.length === 1 && getBaseJob(item.jobs[0]!) !== undefined);
}

describe('指定技能傷害詞綴', () => {
  it('第 1～3 階只收一轉技能，第 4 階才加入二轉技能', () => {
    const item = secondJobItem();
    if (!item) return;
    const base = gearSkillDamageTargets(item.id, 3);
    const upper = gearSkillDamageTargets(item.id, 4);
    expect(base.length).toBeGreaterThan(0);
    expect(upper.length).toBeGreaterThan(base.length);
    expect(base.every((id) => upper.includes(id))).toBe(true);
  });

  it('二轉限定的裝備在第 1 階也繼承一轉技能', () => {
    const item = secondJobItem();
    if (!item) return;
    expect(gearSkillDamageTargets(item.id, 1).length).toBeGreaterThan(0);
  });

  it('候選都是主動技能，且普攻與每招技能機率相同', () => {
    const item = secondJobItem();
    if (!item) return;
    const targets = gearSkillDamageTargets(item.id, 4);
    expect(targets.every((id) => ACTIVE_SKILL_SPECS[id] !== undefined)).toBe(true);
    expect(gearSkillDamageCandidates(item.id, 4, false)).toEqual(['basic', ...targets]);
    expect(gearSkillDamageCandidates(item.id, 4, true)).toEqual(targets);
  });

  it('傷害加成落在 10%～20%', () => {
    expect(rollSkillDamageAffixValue(() => 0)).toBe(0.1);
    expect(rollSkillDamageAffixValue(() => 0.999999)).toBe(0.2);
  });

  it('傳說以上的掉落多一欄，普攻已存在時不重複抽普攻', () => {
    const weapon = Object.values(EQUIPMENT_CATALOG).find((item) => item.slot === 'weapon' && item.jobs?.length)!;
    const affixes = rollTieredSlotAffixes(weapon.id, RarityIndex.Legendary, 4, sequence([0.3, 0.6, 0.1, 0.9, 0.5]), 1, 2);
    const basic = affixes.filter((affix) => affix.stat === 'basic');
    expect(basic).toHaveLength(1);
    const last = affixes.at(-1)!;
    expect(last.stat).toBe('skill');
    expect(last.skill).toBeTruthy();
    expect(last.value).toBeGreaterThanOrEqual(0.1);
    expect(last.value).toBeLessThanOrEqual(0.2);
  });

  it('沒有技能詞綴規則時維持原本五欄', () => {
    const weapon = Object.values(EQUIPMENT_CATALOG).find((item) => item.slot === 'weapon' && item.jobs?.length)!;
    const affixes = rollTieredSlotAffixes(weapon.id, RarityIndex.Legendary, 4, sequence([0.3, 0.6, 0.1]), undefined, 2);
    expect(affixes.some((affix) => affix.stat === 'skill')).toBe(false);
  });
});
