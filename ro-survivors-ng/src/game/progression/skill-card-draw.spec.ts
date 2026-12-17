import { describe, expect, it } from 'vitest';
import { integerAspectGain } from '../combat/battle-constants';
import { createRuntimeSkillSlot } from '../skills/skill-executor';
import type { ExpeditionPlan } from '../equipment/loadouts/expedition';
import type { JobId } from '../jobs/job.constants';
import { talentBranchFits } from './talent-cards';
import { rollLevelUpChoices, type LevelPickerRollContext } from './level-up-options';
import { rollGenericUpgrade, rollTalentCard, skillCardKind } from './skill-card-draw';

describe('抽卡流程步驟 2：依技能下一級決定卡種', () => {
  it.each([
    [2, 'upgrade'], [3, 'talent'], [4, 'upgrade'], [6, 'talent'], [9, 'talent'],
    [10, 'threshold'], [20, 'threshold'], [30, 'threshold'], [12, 'talent'],
  ] as const)('下一級 %i → %s（10 的倍數優先於 3 的倍數）', (level, kind) => {
    expect(skillCardKind(level)).toBe(kind);
  });
});

describe('抽卡流程步驟 4：強化卡抽通用詞綴', () => {
  it.each([[0, 1], [1, 1], [2, 2], [3, 3], [4, 3]])('稀有度 %i 的目標／數量卡 +%i', (rarity, gain) => {
    expect(integerAspectGain(rarity)).toBe(gain);
  });

  it('強化卡不出機制卡，詞綴來自技能自己的標籤，傷害卡有面額', () => {
    const slot = createRuntimeSkillSlot('firebolt', false);
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const entry = rollGenericUpgrade(slot, i % 5, Math.random, new Set());
      expect(entry.aspect).not.toBe('effect');
      expect(entry.amount).toBeGreaterThan(0);
      seen.add(entry.aspect);
    }
    expect(seen.has('dmg')).toBe(true);
    expect(seen.has('cd')).toBe(true);
  });

  it('被禁用的面向不會被抽到', () => {
    const slot = createRuntimeSkillSlot('firebolt', false);
    for (let i = 0; i < 100; i++) {
      expect(rollGenericUpgrade(slot, 2, Math.random, new Set(['firebolt:cd'])).aspect).not.toBe('cd');
    }
  });
});

describe('天賦池抽完時的後備', () => {
  it('Lv.2→Lv.3 的天賦輪池子為空時，改發該技能的強化卡', () => {
    const slot = createRuntimeSkillSlot('firebolt', false);
    slot.level = 2;
    const plan = { pool: [], limit: 4, core: null, banished: [], talentDraws: 0, talentPool: {}, pickedTalents: {} } as unknown as ExpeditionPlan;
    const ctx = {
      jobId: 'mage' as JobId, maxSkills: 4, learnedTalentSkills: [], hasShield: false, slots: [slot.id],
      activeSkills: [slot], passiveRanks: {}, discovery: 0, easyMode: false, banishedIds: new Set<string>(),
      focusedIds: new Set<string>(), rng: () => 0.5, expedition: plan,
    } as LevelPickerRollContext;
    const choices = rollLevelUpChoices(ctx);
    expect(choices.some(card => card.kind === 'talent')).toBe(false);
    expect(choices).toContainEqual(expect.objectContaining({ kind: 'upgrade_skill', targetId: slot.id }));
  });

  it.each(['firebolt', 'lightning'])('%s 轉換後的天賦輪改抽技能強化', id => {
    const slot = createRuntimeSkillSlot(id, false);
    slot.level = 2;
    const plan = { pool: [], limit: 4, core: null, banished: [], talentDraws: 0,
      talentPool: { 'mage.0.meteor': 5 }, pickedTalents: { 'mage.1.slow': 1 } } as unknown as ExpeditionPlan;
    const ctx = {
      jobId: 'mage' as JobId, maxSkills: 4, learnedTalentSkills: [], hasShield: false, slots: [slot.id],
      activeSkills: [slot], passiveRanks: {}, discovery: 0, easyMode: false, banishedIds: new Set<string>(),
      focusedIds: new Set<string>(), rng: () => 0.5, expedition: plan,
    } as LevelPickerRollContext;
    expect(rollTalentCard(slot, plan, [slot], undefined, false, ctx.rng)).toBeUndefined();
    expect(rollLevelUpChoices(ctx)).toContainEqual(expect.objectContaining({ kind: 'upgrade_skill', targetId: id }));
    const meteor = createRuntimeSkillSlot('meteor_storm', false);
    const card = rollTalentCard(meteor, plan, [slot, meteor], undefined, false, ctx.rng);
    expect(card?.appliesToKeys).toEqual(['skill.meteorStorm.name']);
  });

  it('沒有指定技能的通用節點也能在任何一招的天賦輪抽到', () => {
    const slot = createRuntimeSkillSlot('firebolt', false);
    slot.level = 2;
    const plan = { pool: [], limit: 4, core: null, banished: [], talentDraws: 0,
      talentPool: { 'mage.0.pyromaniac': 4 }, pickedTalents: {} } as unknown as ExpeditionPlan;
    const card = rollTalentCard(slot, plan, [slot], undefined, false, () => 0.5);
    expect(card?.targetId).toBe('mage.0.pyromaniac');
  });

  it('冰封之箭只供原生冰箭術選取，其他水系技能不適用', () => {
    const id = 'mage.1.frozen_bolt';
    const plan = { talentPool: { [id]: 3 }, pickedTalents: { 'mage.1.slow': 1 } } as unknown as ExpeditionPlan;
    const cold = createRuntimeSkillSlot('coldbolt', false);
    const frost = createRuntimeSkillSlot('frost_diver', false);
    expect(rollTalentCard(frost, plan, [cold, frost], undefined, false, () => 0.5)).toBeUndefined();
    expect(rollTalentCard(cold, plan, [cold, frost], undefined, false, () => 0.5))
      .toMatchObject({ targetId: id, rarity: 2, appliesToKeys: ['skill.coldbolt.name'] });
  });

  it('通用節點只出現在同分支技能的天賦輪（殘留冰霜不進雷擊術）', () => {
    const plan = { pool: [], limit: 4, core: null, banished: [], talentDraws: 0,
      talentPool: { 'mage.1.slow': 4 }, pickedTalents: {} } as unknown as ExpeditionPlan;
    const lightning = createRuntimeSkillSlot('lightning', false);
    const cold = createRuntimeSkillSlot('coldbolt', false);
    expect(rollTalentCard(lightning, plan, [lightning, cold], undefined, false, () => 0.5)).toBeUndefined();
    expect(rollTalentCard(cold, plan, [lightning, cold], undefined, false, () => 0.5)?.targetId).toBe('mage.1.slow');
  });

  it('通用天賦依標籤比對：雙生之火（火）顯示在火箭術，不顯示在冰箭術', () => {
    expect(talentBranchFits('mage.0.meteor', 'firebolt')).toBe(true);
    expect(talentBranchFits('mage.0.meteor', 'coldbolt')).toBe(false);
    expect(talentBranchFits('mage.1.slow', 'coldbolt')).toBe(true);
    expect(talentBranchFits('mage.1.slow', 'lightning')).toBe(false);
    expect(talentBranchFits('mage.0.firebolt_dmg', 'firebolt')).toBe(true);
    expect(talentBranchFits('mage.0.firebolt_dmg', 'coldbolt')).toBe(false);
  });

  it('天賦卡列出可使用此天賦的已學技能（雙生之火：火箭術，不含冰箭術）', () => {
    const fire = createRuntimeSkillSlot('firebolt', false);
    const cold = createRuntimeSkillSlot('coldbolt', false);
    const plan = { pool: [], limit: 4, core: null, banished: [], talentDraws: 0,
      talentPool: { 'mage.0.meteor': 5 }, pickedTalents: {} } as unknown as ExpeditionPlan;
    const card = rollTalentCard(fire, plan, [fire, cold], undefined, false, () => 0.5);
    expect(card?.rarity).toBe(4);
    expect(card?.appliesToKeys).toEqual(['skill.firebolt.name']);
  });
});
