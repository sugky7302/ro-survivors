import { describe, expect, it } from 'vitest';

import { expeditionUpgrade } from '../progression/level-up-options';
import {
  applyCastCards, eligibleCastCards, hasMechanicCard, MANA_FLOW_CUT_MS, SURGE_EVERY,
} from './mechanic-cards.catalog';
import { applySkillUpgrade, createRuntimeSkillSlot } from './skill-executor';

function take(slot: ReturnType<typeof createRuntimeSkillSlot>, effect: string, rarity = 4) {
  applySkillUpgrade(slot, { aspect: 'effect', rarity, amount: 0, effect });
}

describe('施放類機制卡', () => {
  it('基本攻擊不出現，已取得的不再出現', () => {
    expect(eligibleCastCards(createRuntimeSkillSlot('atk_bow', true))).toEqual([]);
    const slot = createRuntimeSkillSlot('firebolt', false);
    expect(eligibleCastCards(slot).map(card => card.effect))
      .toEqual(['battle.card.manaFlow', 'battle.card.chainSpell', 'battle.card.surge']);
    take(slot, 'battle.card.manaFlow');
    expect(hasMechanicCard(slot, 'battle.card.manaFlow')).toBe(true);
    expect(eligibleCastCards(slot).map(card => card.effect)).not.toContain('battle.card.manaFlow');
  });

  it('魔力回流只縮短其他招的冷卻，不低於 0，也不影響基本攻擊', () => {
    const caster = createRuntimeSkillSlot('firebolt', false);
    const other = createRuntimeSkillSlot('coldbolt', false);
    const basic = createRuntimeSkillSlot('atk_rod', true);
    other.cooldownMs = 3000; basic.cooldownMs = 500; caster.cooldownMs = 2000;
    take(caster, 'battle.card.manaFlow');
    applyCastCards([caster, other, basic], 'firebolt', () => 0.99);
    expect(other.cooldownMs).toBe(3000 - MANA_FLOW_CUT_MS);
    expect(basic.cooldownMs).toBe(500);
    expect(caster.cooldownMs).toBe(2000);
    other.cooldownMs = 400;
    applyCastCards([caster, other, basic], 'firebolt', () => 0.99);
    expect(other.cooldownMs).toBe(0);
  });

  it('連鎖咒文在擲中時讓另一招立即就緒，沒擲中時不動', () => {
    const caster = createRuntimeSkillSlot('firebolt', false);
    const other = createRuntimeSkillSlot('coldbolt', false);
    other.cooldownMs = 5000;
    take(caster, 'battle.card.chainSpell');
    applyCastCards([caster, other], 'firebolt', () => 0.5);
    expect(other.cooldownMs).toBe(5000);
    const draws = [0.1, 0];
    applyCastCards([caster, other], 'firebolt', () => draws.shift()!);
    expect(other.cooldownMs).toBe(0);
  });

  it('蓄勢待發每第 4 次施放重置冷卻', () => {
    const caster = createRuntimeSkillSlot('firebolt', false);
    take(caster, 'battle.card.surge');
    for (let casts = 1; casts <= SURGE_EVERY * 2; casts++) {
      caster.casts = casts;
      caster.cooldownMs = 4000;
      applyCastCards([caster], 'firebolt', () => 0.99);
      expect(caster.cooldownMs).toBe(casts % SURGE_EVERY === 0 ? 0 : 4000);
    }
  });

  it('只有橘卡強化有機會改出機制卡，紫以下不會', () => {
    const slot = createRuntimeSkillSlot('firebolt', false);
    const card = expeditionUpgrade(slot, 4, () => 0, new Set());
    expect(card.effect).toBe('battle.card.manaFlow');
    for (const rarity of [0, 1, 2, 3]) {
      for (let i = 0; i < 20; i++) {
        expect(expeditionUpgrade(slot, rarity, () => i / 20, new Set()).effect?.startsWith('battle.card.')).toBeFalsy();
      }
    }
    expect(expeditionUpgrade(slot, 4, () => 0, new Set(['firebolt:effect'])).effect).not.toBe('battle.card.manaFlow');
  });
});
