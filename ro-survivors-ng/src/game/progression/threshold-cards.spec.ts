import { describe, expect, it } from 'vitest';

import { eligibleThresholdCards } from '../skills/mechanic-cards.catalog';
import { applySkillUpgrade, createRuntimeSkillSlot } from '../skills/skill-executor';
import { buildThresholdChoice, rollLevelUpChoices, type LevelPickerRollContext } from './level-up-options';
import type { JobId } from '../jobs/job.constants';

function context(skills: ReturnType<typeof createRuntimeSkillSlot>[], rng = () => 0.5): LevelPickerRollContext {
  return {
    jobId: 'archer' as JobId,
    maxSkills: 4,
    learnedTalentSkills: [],
    hasShield: false,
    slots: skills.map(s => s.id),
    activeSkills: skills,
    passiveRanks: {},
    discovery: 0,
    easyMode: false,
    banishedIds: new Set(),
    focusedIds: new Set(),
    rng,
  };
}

describe('門檻卡', () => {
  it('箭雨卡只給火箭術、冰箭術、雷擊術，Lv.3 起出現並加 2 個目標', () => {
    for (const id of ['firebolt', 'coldbolt', 'lightning']) {
      const slot = createRuntimeSkillSlot(id, false);
      expect(eligibleThresholdCards(slot).map(card => card.effect)).not.toContain('battle.card.arrowRain');
      slot.level = 3;
      expect(eligibleThresholdCards(slot).map(card => card.effect)).toContain('battle.card.arrowRain');
      applySkillUpgrade(slot, { aspect: 'effect', rarity: 2, amount: 0, effect: 'battle.card.arrowRain' });
      expect(slot.mods.targets).toBe(2);
      expect(eligibleThresholdCards(slot).map(card => card.effect)).not.toContain('battle.card.arrowRain');
    }
    const other = createRuntimeSkillSlot('phantasmic_arrow', false);
    other.level = 3;
    expect(eligibleThresholdCards(other).map(card => card.effect)).not.toContain('battle.card.arrowRain');
  });

  it('技能未達 Lv.5 時不出現，達標後出現數量與範圍卡', () => {
    const slot = createRuntimeSkillSlot('phantasmic_arrow', false);
    expect(eligibleThresholdCards(slot)).toEqual([]);
    slot.level = 5;
    expect(eligibleThresholdCards(slot).map(card => card.effect)).toEqual(['battle.card.volley5', 'battle.card.wide5']);
    slot.level = 10;
    expect(eligibleThresholdCards(slot).map(card => card.effect)).toContain('battle.card.apex10');
  });

  it('取得後加成寫入技能並不再出現，重建歷程時結果相同', () => {
    const slot = createRuntimeSkillSlot('phantasmic_arrow', false);
    slot.level = 5;
    const card = buildThresholdChoice(context([slot]))!;
    expect(card.effect).toBe('battle.card.volley5');
    applySkillUpgrade(slot, { aspect: 'effect', rarity: card.rarity, amount: 0, effect: card.effect });
    expect(slot.mods.count).toBe(1);
    expect(eligibleThresholdCards(slot).map(c => c.effect)).not.toContain('battle.card.volley5');

    const rebuilt = createRuntimeSkillSlot('phantasmic_arrow', false);
    for (const entry of slot.history) applySkillUpgrade(rebuilt, entry);
    expect(rebuilt.mods).toEqual(slot.mods);
  });

  it('沒有可用的招式時不產生門檻卡，基本攻擊不出現', () => {
    const basic = createRuntimeSkillSlot('atk_bow', true);
    basic.level = 10;
    expect(eligibleThresholdCards(basic)).toEqual([]);
    expect(buildThresholdChoice(context([basic]))).toBeUndefined();
  });

  it('遠征升級三選一在技能達標後保證提供門檻卡', () => {
    const slot = createRuntimeSkillSlot('phantasmic_arrow', false);
    slot.level = 5;
    const ctx = {
      ...context([slot]),
      expedition: { core: 'phantasmic_arrow', banished: [], pool: [] },
    } as unknown as LevelPickerRollContext;
    for (let i = 0; i < 20; i++) {
      const choices = rollLevelUpChoices({ ...ctx, rng: () => i / 20 });
      expect(choices.some(c => c.effect === 'battle.card.volley5')).toBe(true);
    }
  });
});
