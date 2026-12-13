import { describe, expect, it } from 'vitest';

import {
  DEFAULT_DIFFICULTY,
  DIFFICULTY_SLIDERS,
  DIFFICULTY_STORAGE_KEY,
  MAX_SOLO_REWARD_MULT,
  TIER3_MODIFIERS,
  applyEasyPreset,
  calculateBaseRewardMult,
  calculateFinalDropMult,
  clearTier3Modifiers,
  countTier3Modifiers,
  encodeTier3ModifierMask,
  getSliderByKey,
  getSliderMax,
  normalizeDifficulty,
  scaleByTier3Modifiers,
} from './index';

describe('game/difficulty 靜態資料與常數', () => {
  it('包含 5 個難度滑桿、4 個 Tier 3 詞條與正確的儲存鍵', () => {
    expect(DIFFICULTY_STORAGE_KEY).toBe('ro-survivors.difficulty.v1');
    expect(DIFFICULTY_SLIDERS).toHaveLength(5);
    expect(TIER3_MODIFIERS).toHaveLength(4);
    const countSlider = getSliderByKey('count')!;
    expect(getSliderMax(countSlider, false)).toBe(3);
    expect(getSliderMax(countSlider, true)).toBe(3.5);
  });
});

describe('game/difficulty 獎勵與掉落倍率公式', () => {
  it('全最小 = 1.0、全 max = 2.0、單機全 soloMax = 2.5', () => {
    expect(calculateBaseRewardMult(DEFAULT_DIFFICULTY)).toBeCloseTo(1, 6);

    const allMax = { count: 3, damage: 1.5, hp: 2, speed: 1.5, events: 2 };
    expect(calculateBaseRewardMult(allMax)).toBeCloseTo(2, 6);

    const allSoloMax = { count: 3.5, damage: 1.75, hp: 2.5, speed: 1.75, events: 2.5 };
    expect(calculateBaseRewardMult(allSoloMax)).toBeCloseTo(MAX_SOLO_REWARD_MULT, 6);
  });

  it('calculateFinalDropMult 在 1／2／3 倍速使用同一掉落倍率', () => {
    const allMax = { count: 3, damage: 1.5, hp: 2, speed: 1.5, events: 2 };
    expect(calculateFinalDropMult({ ...allMax, pace: 1 })).toBeCloseTo(2, 6);
    expect(calculateFinalDropMult({ ...allMax, pace: 2 })).toBeCloseTo(2, 6);
    expect(calculateFinalDropMult({ ...allMax, pace: 3 })).toBeCloseTo(2, 6);
  });
});

describe('game/difficulty Tier 3 詞條與正規化規則', () => {
  it('全部 16 種詞條組合在存檔往返後保留遮罩，簡易模式清除所有詞條', () => {
    for (let mask = 0; mask < 16; mask++) {
      const flags = Object.fromEntries(TIER3_MODIFIERS.map(({ key, bit }) => [key, mask & bit ? 1 : 0]));
      const config = normalizeDifficulty(flags);
      expect(encodeTier3ModifierMask(config)).toBe(mask);
      expect(normalizeDifficulty(JSON.parse(JSON.stringify(config)))).toEqual(config);
      expect(encodeTier3ModifierMask(normalizeDifficulty({ ...config, easy: 1 }))).toBe(0);
    }
  });

  it('Tier 3 計數、位元遮罩、清除與 +20% 進位縮放正確', () => {
    const cfg = { ...DEFAULT_DIFFICULTY, bossUp: 1 as const, totem: 1 as const, caster: 1 as const };
    expect(countTier3Modifiers(cfg)).toBe(3);
    expect(encodeTier3ModifierMask(cfg)).toBe(1 | 4 | 8);
    expect(scaleByTier3Modifiers(10, 0)).toBe(10);
    expect(scaleByTier3Modifiers(10, 1)).toBe(12);
    expect(scaleByTier3Modifiers(11, 1)).toBe(14); // ceil(11 * 1.2 = 13.2) = 14

    const cleared = clearTier3Modifiers(cfg);
    expect(countTier3Modifiers(cleared)).toBe(0);
    expect(encodeTier3ModifierMask(cleared)).toBe(0);
  });

  it('normalizeDifficulty 依單機／多人夾限並於簡易模式停用 Tier 3 詞條', () => {
    const soloNorm = normalizeDifficulty(
      {
        count: 99,
        damage: 0,
        hp: Number.NaN,
        speed: 1.75,
        events: 2.5,
        pace: 3,
        pick: 5,
        bank: 1,
        easy: 0,
        bossUp: 1,
      },
      true,
    );
    expect(soloNorm.count).toBe(3.5);
    expect(soloNorm.damage).toBe(1);
    expect(soloNorm.hp).toBe(1);
    expect(soloNorm.pace).toBe(3);
    expect(soloNorm.pick).toBe(2);
    expect(soloNorm.bank).toBe(1);
    expect(soloNorm.bossUp).toBe(1);

    // 多人模式：夾限至 max，pace 強制回 1
    const partyNorm = normalizeDifficulty({ count: 3.5, pace: 3 }, false);
    expect(partyNorm.count).toBe(3);
    expect(partyNorm.pace).toBe(1);

    // 簡易模式啟用時，Tier 3 詞條一律歸零
    const easyNorm = normalizeDifficulty({ easy: 1, bossUp: 1, revenge: 1, totem: 1, caster: 1 }, true);
    expect(easyNorm.easy).toBe(1);
    expect(countTier3Modifiers(easyNorm)).toBe(0);

    const preset = applyEasyPreset({ ...DEFAULT_DIFFICULTY, easy: 1 });
    expect(preset.count).toBe(2.5);
    expect(preset.events).toBe(2);
    expect(preset.easy).toBe(1);
  });
});
