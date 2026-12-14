import { basicAttackOverflowForStats, rawSkillCooldownMs } from '../combat/attack-speed';
import { describe, expect, it } from 'vitest';
import { normalizeAccountStash } from '../inventory/account-stash';
import { expeditionGear } from '../inventory/expedition-inventory';
import { BASE_LIMITS, baseThreshold } from './base-progress';
import { getBlacksmithRefinePreview, promoteBase, promotionBranches } from './forge/blacksmith.rules';
import { computeRawBaseStats, computeRefinedBaseStats, getGearAffixRefineMultiplier } from './refine.rules';

const item = {
  uid: 'a', itemId: 1104, quality: 3, tier: 1, refine: 6, baseProgress: { tier: 1, fp: 2 },
  cards: [4004], affixes: [{ stat: 'str', value: 1 }],
} as const;
const stock = normalizeAccountStash({ inventory: [item], baseStones: { 2: 1, 3: 1 } });

describe('基底升階', () => {
  it('只增加容量與空孔，消耗一顆對應升階石並保留已用 FP', () => {
    const original = stock.inventory[0]!;
    expect(promotionBranches(original)).toEqual(['power', 'speed']);
    expect(promotionBranches({ ...original, itemId: 2357 })).toEqual(['defense']);
    const second = promoteBase(stock, original, 'speed', 'hero', [])!;
    const upgraded = second.inventory[0]!;
    expect(upgraded).toMatchObject({ baseProgress: { tier: 2, fp: 6, branch: 'speed' }, runes: [null], cards: item.cards });
    expect(promoteBase(second, upgraded, 'power', 'hero', [])).toBeUndefined();
    const third = promoteBase(second, upgraded, 'speed', 'hero', [])!;
    const last = third.inventory[0]!;
    expect(third.baseStones).toEqual({ 2: 0, 3: 0 });
    expect(last).toMatchObject({ baseProgress: { tier: 3, fp: 10 }, quality: 3, refine: 6,
      affixes: item.affixes, cards: [4004, null], runes: [null] });
    expect(computeRefinedBaseStats(last)).toEqual(computeRefinedBaseStats(item));
    expect(getGearAffixRefineMultiplier(last)).toBe(1);
    expect(computeRefinedBaseStats(last).atk).toBe(Math.round(computeRawBaseStats(last).atk * 1.18));
    expect(promotionBranches(last)).toEqual([]);
    expect(promoteBase(second, original, 'speed', 'hero', [])).toBeUndefined();
    expect(promoteBase({ ...stock, baseStones: {} }, original, 'speed', 'hero', [])).toBeUndefined();
    expect(promoteBase(stock, original, 'speed', 'hero', [{ id: 'b', equipped: { weapon: 'a' } }])).toBeUndefined();
  });

  it.each([1, 2, 3] as const)('檢查 T%i 的孔數、FP、詞綴及精煉上限', tier => {
    const limit = BASE_LIMITS[tier];
    const base = { tier, fp: limit.fp, ...(tier !== 1 && { branch: 'power' as const }) };
    const gear = { ...item, baseProgress: base, refine: limit.refine };
    expect(getBlacksmithRefinePreview(gear, { ...stock, kafra: 999999 })).toMatchObject({
      maxLevel: limit.refine, canRefine: false,
    });
    const data = { ...base, uid: 'a', itemId: 1104, quality: 2, refine: limit.refine,
      cards: Array(limit.cards).fill(null), runes: Array(limit.runes).fill(null),
      affixes: Array(limit.affixes).fill({ id: 'str', tier: 1, value: 1, grafted: false }) };
    expect(expeditionGear.safeParse(data).success).toBe(true);
    for (const key of ['runes', 'cards', 'affixes'] as const) {
      expect(expeditionGear.safeParse({ ...data, [key]: [...data[key], data[key][0] ?? null] }).success).toBe(false);
    }
    for (const key of ['fp', 'refine'] as const) {
      expect(expeditionGear.safeParse({ ...data, [key]: data[key] + 1 }).success).toBe(false);
    }
  });

  it('門檻不重疊，初階只有面板', () => {
    expect(baseThreshold(item.baseProgress, 7)).toBe(0);
    for (const branch of ['power', 'speed', 'defense'] as const) {
      expect([6, 7, 8, 9, 10].map(level => baseThreshold({ tier: 3, branch, fp: 0 }, level)))
        .toEqual(branch === 'speed' ? [0, 1, 1, 2, 3] : [0, 0.02, 0.02, 0.04, 0.06]);
    }
  });
});

it('死靈卡將 192 提高到 194，封頂後只有普攻獲得 12% 加成', () => {
  const stats = { haste: 0, flatAspd: 2 };
  const buffs = { haste: 0, adrenaline: 0 };
  const spec = { cdBase: 0.16 };
  const attack = basicAttackOverflowForStats(spec, stats, buffs, 0);
  expect(attack.cooldownMs).toBe(140);
  expect(attack.damageMultiplier).toBeCloseTo(1.12);
  expect(rawSkillCooldownMs(spec, stats, buffs, 0)).toBe(160);
});
