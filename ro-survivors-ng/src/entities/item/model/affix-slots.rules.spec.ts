import { describe, expect, it } from 'vitest';
import { AFFIX_SLOT_DATA } from './affix-slots.data';
import { rollSlotDropAffixes } from './affix-slots.rules';
import schema from './affix-slots.schema';
import { EQUIPMENT_CATALOG } from './equipment';
import { getAffixStatEffects, getGearBaseBonuses, getRareImplicitEffects } from './equipment.rules';
import { buildGearAffixLines } from './gear-affix-lines';
import { getGearStatEffects } from './gear-effects.rules';
import { scoreItemIntrinsic } from './gearscore.rules';
import { AFFIX_SLOTS_BY_RARITY, PIERCE_ELIGIBLE_WEAPON_TYPES } from './rarity';
import { RarityIndex, type ItemTier } from './types';

/** 直接列出裁決表的九部位基準，防止資料與擲值一起改錯仍通過。 */
const weightFixtures = [
  ['weapon', [], [4, 3, 2, 1], [3, 2, 2, 1, 1]],
  ['shield', ['vit', 'str'], [4, 3, 1], [4, 3, 2, 1]],
  ['armor', ['vit', 'str'], [5, 3, 1], [5, 3, 1, 1]],
  ['head_top', ['int', 'vit'], [4, 3, 1], [4, 2, 1]],
  ['head_mid', ['int', 'dex'], [4, 3, 1], [3, 2, 1]],
  ['head_low', ['vit', 'luk'], [3, 2, 1], [4, 2]],
  ['garment', ['agi', 'vit'], [4, 2, 2], [4, 3, 2]],
  ['shoes', ['agi', 'dex'], [4, 3, 1], [5, 3, 2, 1]],
  ['acc', ['luk', 'dex'], [5, 2, 2, 1], [4, 3, 2, 1]],
] as const;

/** 提供逐欄固定擲值。多擲一次就使測試失敗。 */
function draws(...values: number[]): () => number {
  return () => {
    const value = values.shift();
    if (value === undefined) throw new Error('多消耗了一次詞綴 RNG。');
    return value;
  };
}

describe('一般裝備依部位產生詞綴', () => {
  it.each(weightFixtures)('%s 欄位依裁決使用指定的權重', (kind, preferred, third, fourth) => {
    const slot = AFFIX_SLOT_DATA.slots[kind];
    expect(slot.preferred).toEqual(preferred);
    expect(slot.third.map(({ weight }) => weight)).toEqual(third);
    expect(slot.fourth.map(({ weight }) => weight)).toEqual(fourth);
    const item = Object.values(EQUIPMENT_CATALOG).find((entry) => entry.slot === kind &&
      (kind !== 'weapon' || PIERCE_ELIGIBLE_WEAPON_TYPES.has(entry.wtype ?? '')))!;
    const fixed = new Set(getGearStatEffects({ itemId: item.id, affixPoolRules: 1 }).map(({ stat }) => stat));
    const thirdPool = slot.third.filter(({ stat }) => !fixed.has(getAffixStatEffects([{ stat, value: 1 }])[0]!.stat));
    const weight = thirdPool.reduce((sum, entry) => sum + entry.weight, 0);
    let scanned = 0;
    for (const entry of thirdPool) {
      const left = (scanned + 0.001) / weight;
      scanned += entry.weight;
      const right = (scanned - 0.001) / weight;
      for (const roll of [left, right]) {
        expect(rollSlotDropAffixes(item.id, RarityIndex.Rare, 1, draws(0, roll)).at(-1)!.stat).toBe(entry.stat);
      }
    }
  });

  it('主屬性依武器類型採 2 比 1，六項都有機會，精良只擲一次', () => {
    const primary = ['str', 'agi', 'vit', 'int', 'dex', 'luk'];
    for (const [id, weights] of [
      [1107, [2, 2, 1, 1, 1, 1]],
      [13150, [1, 2, 1, 1, 2, 1]],
    ] as const) {
      const actual = Array.from({ length: 8 }, (_, i) =>
        rollSlotDropAffixes(id, RarityIndex.Uncommon, 1, draws((i + 0.5) / 8))[0]!.stat);
      expect(actual).toEqual(primary.flatMap((stat, i) => Array(weights[i]).fill(stat)));
    }
  });

  it('全目錄三階全部品質有足夠合格候選，隨機詞綴與底材效果不重複', () => {
    for (const item of Object.values(EQUIPMENT_CATALOG)) {
      for (const tier of [1, 2, 3] as const) {
        const fixed = getGearStatEffects({ itemId: item.id, tier, affixPoolRules: 1 });
        for (const quality of Object.values(RarityIndex)) {
          const slots = AFFIX_SLOTS_BY_RARITY[quality];
          for (let n = 0; n < 12; n++) {
            const affixes = rollSlotDropAffixes(item.id, quality, tier, () => (n + 0.5) / 12);
            const sample = `底材 ${item.id} T${tier} 品質 ${quality} 擲值 ${n}`;
            if (affixes.length !== slots.length) throw new Error(`${sample} 詞綴數量不符。`);
            const used = new Set(fixed.map(({ stat }) => stat));
            for (const effect of getAffixStatEffects(affixes)) {
              if (used.has(effect.stat)) throw new Error(`${sample} 重複效果 ${effect.stat}。`);
              used.add(effect.stat);
            }
            if (item.slot !== 'acc' && (used.has('critChance') || used.has('discovery'))) {
              throw new Error(`${sample} 含飾品專屬效果。`);
            }
            if (item.slot !== 'weapon' && (used.has('pierceChance') || used.has('critMult'))) {
              throw new Error(`${sample} 含武器專屬效果。`);
            }
          }
        }
      }
    }
  });

  it('T1／T2／T3 武器依序提供 +3／6／9 百分點。T2 增加 3 GS', () => {
    for (const tier of [1, 2, 3] as const satisfies readonly ItemTier[]) {
      const affixes = rollSlotDropAffixes(1107, RarityIndex.Rare, tier, draws(0, 0));
      expect(affixes[1]).toEqual({ stat: 'critDmg', value: tier * 0.03 });
    }
    const base = { itemId: 1107, tier: 2, quality: RarityIndex.Rare, affixPoolRules: 1 as const };
    const upgraded = { ...base, affixes: [{ stat: 'critDmg' as const, value: 0.06 }] };
    expect(scoreItemIntrinsic(upgraded, 'swordsman') - scoreItemIntrinsic(base, 'swordsman')).toBe(3);
  });

  it('稀有飾品可出暴擊率，史詩飾品第四欄可出尋寶率', () => {
    expect(rollSlotDropAffixes(2619, RarityIndex.Epic, 1, draws(0, 0, 0, 0)).map(({ stat }) => stat))
      .toEqual(['str', 'agi', 'crit', 'discovery']);
  });

  it('隱性及固定替換依實例版本生效，舊品繼續使用原目錄', () => {
    expect(getRareImplicitEffects(1110, 2)).toContainEqual({ stat: 'critChance', value: 0.02 });
    expect(getRareImplicitEffects(1110, 2, 1)).toContainEqual({ stat: 'critMult', value: 0.072 });
    expect(buildGearAffixLines({ itemId: 1110, tier: 2, affixPoolRules: 1 }, (key) => key))
      .toContainEqual({ source: 'fixed', text: '+7.2% equipment.affix.critMult' });
    expect(getGearBaseBonuses(1250).flatMap(({ effects }) => effects).map(({ stat }) => stat)).toContain('critChance');
    expect(getGearBaseBonuses(1250, 1).flatMap(({ effects }) => effects).map(({ stat }) => stat)).toContain('critMult');
    expect(rollSlotDropAffixes(2515, RarityIndex.Epic, 1, draws(0, 0, 0, 0)).slice(2).map(({ stat }) => stat))
      .toEqual(['hp', 'armor']);
  });

  it('資料拒絕空的功能欄位與同一欄重複項', () => {
    const slot = AFFIX_SLOT_DATA.slots.weapon;
    for (const third of [[], [slot.third[0], slot.third[0]]]) {
      expect(schema.safeParse({
        ...AFFIX_SLOT_DATA,
        slots: { ...AFFIX_SLOT_DATA.slots, weapon: { ...slot, third } },
      }).success).toBe(false);
    }
  });
});
