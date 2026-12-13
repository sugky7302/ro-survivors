import { describe, expect, it } from 'vitest';
import { AFFIX_TIER_DATA } from './affix-tiers.catalog';
import {
  affixTierCap, affixTierFloor, affixTierRange, affixTierWeight, hasAffixTierBand, rollAffixTier,
  rollAffixTierValue,
} from './affix-tiers.rules';

/** 固定序列亂數，方便斷言。 */
const draws = (...values: number[]) => {
  let index = 0;
  return () => values[index++ % Math.max(1, values.length)] ?? 0;
};

describe('詞綴階級資料', () => {
  it('每個屬性都有 T1～T7 且範圍不重疊', () => {
    const stats = Object.keys(AFFIX_TIER_DATA.bands);
    expect(stats).toHaveLength(23);
    for (const stat of stats) {
      const bands = AFFIX_TIER_DATA.bands[stat]!.ranges;
      expect(bands, stat).toHaveLength(7);
      for (let i = 0; i < 6; i++) {
        expect(bands[i]![1], `${stat} T${i + 1}`).toBeLessThan(bands[i + 1]![0]);
      }
    }
  });

  it('T6、T7 的幅度大於前段', () => {
    const bands = AFFIX_TIER_DATA.bands['hp']!.ranges;
    const early = bands[1]![0] / bands[0]![0];
    const late = bands[6]![0] / bands[5]![0];
    expect(late).toBeGreaterThan(early);
  });

  it('裝備等級上限與品質下限符合規格', () => {
    expect(affixTierCap(1)).toBe(3);
    expect(affixTierCap(2)).toBe(5);
    expect(affixTierCap(3)).toBe(7);
    expect(affixTierFloor(-1)).toBe(1);
    expect(affixTierFloor(2)).toBe(2);
    expect(affixTierFloor(4)).toBe(3);
    expect(affixTierFloor(5)).toBe(4);
  });

  it('品質下限高於等級上限時以等級上限為準', () => {
    const relicOnLevel1 = affixTierRange(5, 1);
    expect(relicOnLevel1).toEqual({ floor: 3, cap: 3, clamped: true });
    expect(affixTierRange(5, 3)).toEqual({ floor: 4, cap: 7, clamped: false });
  });

  it('擲階權重越高階越稀有，底數為 0.6', () => {
    expect(AFFIX_TIER_DATA.weightBase).toBe(0.6);
    expect(affixTierWeight(4, 4)).toBe(1);
    expect(affixTierWeight(7, 4)).toBeCloseTo(0.6 ** 3);
    expect(affixTierWeight(4, 4)).toBeGreaterThan(affixTierWeight(7, 4));
  });
});

describe('詞綴擲骰', () => {
  it('擲出的階級落在 [下限, 上限] 且偏高階較少', () => {
    const low = draws(0);
    const high = draws(0.999999);
    expect(rollAffixTier(4, 7, low)).toBe(4);
    expect(rollAffixTier(4, 7, high)).toBe(7);

    const counts = new Map<number, number>();
    let seed = 12345;
    /** 以固定種子產生可重現的階級分布樣本。 */
    const rng = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (let i = 0; i < 7000; i++) {
      const tier = rollAffixTier(4, 7, rng);
      counts.set(tier, (counts.get(tier) ?? 0) + 1);
    }
    expect((counts.get(4) ?? 0)).toBeGreaterThan((counts.get(7) ?? 0));
  });

  it('數值落在該階範圍內，整數屬性不帶小數', () => {
    for (const [stat, expectInteger] of [['str', true], ['hp', true], ['armor', false], ['crit', false]] as const) {
      for (let tier = 1; tier <= 7; tier++) {
        const [low, high] = AFFIX_TIER_DATA.bands[stat]!.ranges[tier - 1]!;
        for (const roll of [0, 0.5, 0.999999]) {
          const value = rollAffixTierValue(stat, tier as 1, draws(roll))!;
          expect(value).toBeGreaterThanOrEqual(low);
          expect(value).toBeLessThanOrEqual(high);
          if (expectInteger) expect(Number.isInteger(value)).toBe(true);
        }
      }
    }
  });

  it('未登錄的屬性沒有範圍', () => {
    expect(hasAffixTierBand('skillLevel')).toBe(false);
    expect(rollAffixTierValue('skillLevel', 1, () => 0)).toBeUndefined();
  });
});
