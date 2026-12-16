import { describe, expect, it } from 'vitest';
import { createRuntimeSkillSlot } from '../skills/skill-executor';
import { rollLevelUpChoices, type LevelPickerRollContext } from './picker-system';
import { PASSIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';

/** 建立只含被動技能升級候選的抽取環境（技能欄位已滿，不會抽到新技能）。 */
function passiveContext(passiveValues: Record<string, number>): LevelPickerRollContext {
  return {
    jobId: 'swordsman',
    maxSkills: 1,
    learnedTalentSkills: [],
    hasShield: false,
    slots: ['bash'],
    activeSkills: [createRuntimeSkillSlot('bash', false)],
    passiveRanks: { sword_mastery: 1, sp_recovery: 1 },
    passiveValues,
    discovery: 0,
    easyMode: false,
    banishedIds: new Set<string>(),
    focusedIds: new Set<string>(),
    rng: () => 0.5,
  };
}

describe('升級卡：被動技能也要有「目前值」說明行（使用者 2026-12-08）', () => {
  it('被動技能的目前值與增加量會換成對應屬性的說明行', () => {
    const choices = rollLevelUpChoices(passiveContext({ sword_mastery: 1, sp_recovery: 1 }));
    const mastery = choices.find((c) => c.targetId === 'sword_mastery');
    expect(mastery?.kind).toBe('passive');
    expect(mastery?.lines).toHaveLength(1);
    // damageMult 0.08 × 已累積 1 份 = 目前 +8%，這次再 +8% × 稀有度倍率。
    expect(mastery?.lines?.[0].part.aspect).toBe('dmg');
    expect(mastery?.lines?.[0].current).toBeCloseTo(0.08, 4);
    expect(mastery?.lines?.[0].part.amount).toBe(mastery?.passiveBonuses?.['damageMult']);

    const recovery = choices.find((c) => c.targetId === 'sp_recovery');
    expect(recovery?.lines?.[0].part.aspect).toBe('cd');
  });

  it('被動技能尚未升級過時目前值是 0（卡片仍要顯示目前 +0）', () => {
    const choices = rollLevelUpChoices(passiveContext({}));
    const mastery = choices.find((c) => c.targetId === 'sword_mastery');
    expect(mastery?.lines?.[0].current).toBe(0);
  });

  it('傷害減免和多效果被動都提供數值行', () => {
    expect(PASSIVE_SKILL_SPECS['divine_protection']).toBeTruthy();
    const choices = rollLevelUpChoices({
      ...passiveContext({}),
      activeSkills: [],
      passiveRanks: { divine_protection: 1, pushcart: 1 },
    });
    const coat = choices.find((c) => c.targetId === 'divine_protection');
    expect(coat?.kind).toBe('passive');
    expect(coat?.lines?.[0]?.part.aspect).toBe('damageReduction');
    const pushcart = choices.find((choice) => choice.targetId === 'pushcart');
    expect(pushcart?.lines?.map(({ part }) => part.aspect)).toEqual(['dmg', 'maxHp']);
  });
});
