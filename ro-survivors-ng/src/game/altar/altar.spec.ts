import { describe, expect, it } from 'vitest';

import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { HUNT_CAPS } from '../difficulty/hunt-rewards';
import {
  ALTAR_CURSES, ALTAR_DECLINE_ID, ALTAR_OFFER_COUNT, altarChoices, altarRewardBonus, boostReward,
  curseDamageTakenMult, curseDifficulty, curseHealingMult, huntWithAltarBonus, rollAltarOffer, sanitizeCurses,
} from './altar';

describe('詛咒祭壇規則', () => {
  it('每個詛咒只動敵人或回復，沒有任何減傷', () => {
    for (const curse of ALTAR_CURSES) {
      expect(curse.damageTaken ?? 1).toBeGreaterThanOrEqual(1);
    }
  });

  it('疊加詛咒會乘上敵人強度，沒有詛咒時沿用原物件', () => {
    expect(curseDifficulty(DEFAULT_DIFFICULTY, [])).toBe(DEFAULT_DIFFICULTY);
    const both = curseDifficulty(DEFAULT_DIFFICULTY, ['frenzy', 'swarm', 'armored']);
    expect(both.speed).toBeCloseTo(DEFAULT_DIFFICULTY.speed * 1.15);
    expect(both.count).toBeCloseTo(DEFAULT_DIFFICULTY.count * 1.25);
    expect(both.hp).toBeCloseTo(DEFAULT_DIFFICULTY.hp * 1.2);
    expect(both.damage).toBe(DEFAULT_DIFFICULTY.damage);
  });

  it('脆弱增加承傷，枯竭降低回復', () => {
    expect(curseDamageTakenMult([])).toBe(1);
    expect(curseDamageTakenMult(['fragile'])).toBeCloseTo(1.15);
    expect(curseHealingMult(['drought'])).toBeCloseTo(0.6);
    expect(curseHealingMult(['frenzy'])).toBe(1);
  });

  it('每個詛咒 +10% 獎勵，且受誓約同一組上限', () => {
    expect(altarRewardBonus(['frenzy', 'swarm'])).toBeCloseTo(0.2);
    expect(boostReward(2, 0.3, HUNT_CAPS.exp)).toBeCloseTo(2.6);
    expect(boostReward(2.9, 0.3, HUNT_CAPS.exp)).toBe(HUNT_CAPS.exp);
    // 已達上限的倍率不會被調低。
    expect(boostReward(HUNT_CAPS.gear, 0.3, HUNT_CAPS.gear)).toBe(HUNT_CAPS.gear);
    expect(boostReward(5, 0.3, HUNT_CAPS.exp)).toBe(5);
    expect(boostReward(2, 0, HUNT_CAPS.exp)).toBe(2);
  });

  it('狩獵獎勵併入祭壇加成後各項都不超過上限', () => {
    const hunt = {
      selection: {}, rewards: { base: 3, bonus: 0.6, exp: HUNT_CAPS.exp, gear: 3, jewel: 2, card: 2, raw: 4, saturated: false },
    } as unknown as NonNullable<Parameters<typeof huntWithAltarBonus>[0]>;
    const boosted = huntWithAltarBonus(hunt, 0.3)!;
    expect(boosted.rewards.exp).toBe(HUNT_CAPS.exp);
    expect(boosted.rewards.gear).toBeCloseTo(Math.min(HUNT_CAPS.gear, 3.9));
    expect(huntWithAltarBonus(hunt, 0)).toBe(hunt);
    expect(huntWithAltarBonus(undefined, 0.3)).toBeUndefined();
  });

  it('只從尚未接受的詛咒中抽三個，不重複', () => {
    const offer = rollAltarOffer(['frenzy'], () => 0.3);
    expect(offer).toHaveLength(ALTAR_OFFER_COUNT);
    expect(new Set(offer).size).toBe(offer.length);
    expect(offer).not.toContain('frenzy');
    expect(rollAltarOffer(ALTAR_CURSES.map(({ id }) => id), () => 0.5)).toEqual([]);
  });

  it('選單多一張「不接受」，存檔過濾未知與重複的詛咒', () => {
    const choices = altarChoices(['frenzy', 'swarm', 'fragile']);
    expect(choices).toHaveLength(4);
    expect(choices.at(-1)?.id).toBe(ALTAR_DECLINE_ID);
    expect(sanitizeCurses(['frenzy', 'frenzy', 'nope', 3])).toEqual(['frenzy']);
    expect(sanitizeCurses(undefined)).toEqual([]);
  });
});
