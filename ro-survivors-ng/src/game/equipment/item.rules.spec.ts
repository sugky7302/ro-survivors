import { WeaponType } from '../items/item-identifiers';
import { describe, expect, it } from 'vitest';
import { EQUIPMENT_SLOTS, RARITIES, RELIC_ITEM_IDS } from '../items';
import {
  EQUIPMENT_CATALOG, MAX_REFINE_LEVEL, RARE_IMPLICIT_DEFINITIONS, RARE_IMPLICIT_MAP, REFINE_ORE_IDS,
  attemptRefine, calculateItemGearScore, canEquipInSlot, canRefineInstance, computeRawBaseStats,
  computeRefinedBaseStats, defToDamageReduction, getAffixStatEffects, getBaseAffixSlotCount,
  getCardSlotCount, getEquipmentById, getGearStatEffects, getOffensiveAffixPool,
  getRareImplicitEffects, getRefineKind, getRefineMultiplier, getRefineOreId, getRefineOrePrice, getRefineSellRefund,
  getRefineSuccessRate, getSafeRefineLevel, isRelicItem, isTwoHandedWeapon, isValidGearInstance,
  rollRarityIndex, scoreItemIntrinsic, scoreItemTierAndQuality,
} from './index';

describe('裝備靜態資料完整性', () => {
  it('包含完整 306 件裝備、10 個裝備欄、6 階稀有度與 6 件聖物', () => {
    expect(Object.keys(EQUIPMENT_CATALOG)).toHaveLength(306);
    expect(EQUIPMENT_SLOTS).toHaveLength(10);
    expect(RARITIES).toHaveLength(6);
    expect(RELIC_ITEM_IDS.size).toBe(6);
    expect(Object.keys(RARE_IMPLICIT_DEFINITIONS)).toHaveLength(27);
    expect(Object.keys(RARE_IMPLICIT_MAP)).toHaveLength(221);
  });

  it('核心稀有度只保存倍率與顯示鍵，色碼由介面提供', () => {
    for (const rarity of RARITIES) {
      expect(rarity).not.toHaveProperty('hex');
      expect(rarity).not.toHaveProperty('hexDark');
      expect(rarity).not.toHaveProperty('color');
    }
  });

  it('所有聖物 ID 皆存在於目錄且標記為 relic', () => {
    for (const id of RELIC_ITEM_IDS) {
      const def = getEquipmentById(id);
      expect(def).toBeDefined();
      expect(def?.relic).toBe(true);
      expect(isRelicItem(id)).toBe(true);
    }
  });
});

describe('裝備規則', () => {
  it('正確判定裝備欄位相容性（含 acc1 / acc2）', () => {
    const megingjard = getEquipmentById(2629);
    expect(canEquipInSlot(megingjard, 'acc1')).toBe(true);
    expect(canEquipInSlot(megingjard, 'acc2')).toBe(true);
    expect(canEquipInSlot(megingjard, 'armor')).toBe(false);
  });

  it('正確判定單手與雙手武器', () => {
    const sword = getEquipmentById(1104); // 單手劍
    const twoHand = Object.values(EQUIPMENT_CATALOG).find((d) => d.wtype === WeaponType.TwoHandSword);
    expect(isTwoHandedWeapon(sword)).toBe(false);
    expect(isTwoHandedWeapon(twoHand)).toBe(true);
  });

  it('依武器／非武器與品質計算卡片插槽數（WX）', () => {
    // 1101 新手長劍 starter=true, cardSlots=0
    expect(getCardSlotCount(1101, 4)).toBe(0);
    // 1104 非新手武器 -> [0, 1, 2, 3, 4, 4]
    expect([0, 1, 2, 3, 4, 5].map((q) => getCardSlotCount(1104, q))).toEqual([0, 1, 2, 3, 4, 4]);
    // 2357 防具 -> [0, 0, 1, 1, 2, 2]
    expect([0, 1, 2, 3, 4, 5].map((q) => getCardSlotCount(2357, q))).toEqual([0, 0, 1, 1, 2, 2]);
  });

  it('稀有裝備隱性加成會隨階級線性放大', () => {
    const t1 = getRareImplicitEffects(1104, 1);
    const t3 = getRareImplicitEffects(1104, 3);
    expect(t1).toHaveLength(1);
    expect(t1[0]?.stat).toBe('areaMult');
    expect(t3[0]?.value).toBeCloseTo((t1[0]?.value ?? 0) * 3, 6);
  });

  it('詞綴槽位數、進攻池與屬性展開正確', () => {
    expect([0, 1, 2, 3, 4, 5].map((q) => getBaseAffixSlotCount(q))).toEqual([0, 1, 2, 4, 4, 4]);
    expect(getOffensiveAffixPool(2357)).toContain('pierce'); // armor
    expect(getOffensiveAffixPool(1104)).not.toContain('pierce'); // 單手劍不可出貫穿
    const effects = getAffixStatEffects([
      { stat: 'str', value: 3 },
      { stat: 'crit', value: 0.02 },
      { stat: 'pickup', value: 0.1 },
      { stat: 'skill', value: 0.15, skill: 'bash' },
    ]);
    expect(effects).toEqual([
      { stat: 'str', value: 3 },
      { stat: 'critChance', value: 0.02 },
      { stat: 'pickupRadius', value: 13 },
    ]);
  });

  it('rollRarityIndex 支援聖物固定回傳 5 與決定性 rng', () => {
    expect(rollRarityIndex(0, 0, true)).toBe(5);
    expect(rollRarityIndex(2, 0, false, () => 0)).toBe(2);
    expect(rollRarityIndex(0, 0, false, () => 0.999999)).toBe(4);
  });

  it('isValidGearInstance 驗證實例結構', () => {
    expect(
      isValidGearInstance({
        uid: 'g-1',
        itemId: 1104,
        quality: 3,
        refine: 5,
        cards: [4001, null],
        jewels: ['g.str.2'],
      }),
    ).toBe(true);
    expect(isValidGearInstance({ uid: '', itemId: 1104, cards: [] })).toBe(false);
    expect(isValidGearInstance({ uid: 'g-1', itemId: 1104, refine: 11, cards: [] })).toBe(false);
    expect(isValidGearInstance({ uid: 'g-1', itemId: 1104, cards: [1, 2, 3, 4, 5] })).toBe(false);
  });

  it('getGearStatEffects：品質 0 的 Falchion 也含稀有內建 ★ area；精煉 +3 三類效果都乘上倍率', () => {
    const effects = getGearStatEffects({
      itemId: 1104,
      tier: 1,
      refine: 3,
      affixes: [{ stat: 'str', value: 3 }],
    });
    // 品質 0 仍含稀有內建詞條 areaMult（原作 YX 不設品質條件）
    const area = effects.find((e) => e.stat === 'areaMult');
    expect(area).toBeTruthy();
    // 精煉 +3 倍率 1.12：隨機詞綴主要素質 STR 取整 3（原作 ic 乘倍率後取整）；稀有內建 areaMult 0.01 → 0.0112
    expect(effects.find((e) => e.stat === 'str')?.value).toBe(3);
    expect(area?.value).toBeCloseTo(0.0112, 4);
  });

  it('getGearStatEffects：稀有內建詞條的主要素質也在乘倍率後取整（原作 YO.str = lc = ic("str")）', () => {
    const rareStr = getRareImplicitEffects(1135, 1).find((e) => e.stat === 'str');
    expect(rareStr).toBeTruthy();
    const effects = getGearStatEffects({ itemId: 1135, tier: 1, refine: 3, affixes: [] });
    const str = effects.filter((e) => e.stat === 'str');
    expect(str).toHaveLength(1);
    expect(Number.isInteger(str[0].value)).toBe(true);
    expect(str[0].value).toBe(Math.round(rareStr!.value * 1.12));
  });
});

describe('裝備精煉與基礎數值規則', () => {
  it('正確分類可精煉與不可精煉裝備', () => {
    expect(getRefineKind(getEquipmentById(1101))).toBeNull(); // starter
    expect(getRefineKind(getEquipmentById(2629))).toBeNull(); // acc
    expect(getRefineKind(getEquipmentById(2201))).toBeNull(); // head_mid
    expect(getRefineKind(getEquipmentById(2297))).toBeNull(); // head_low
    expect(getRefineKind(getEquipmentById(1104))).toBe('weapon');
    expect(getRefineKind(getEquipmentById(2357))).toBe('armor');
    expect(getSafeRefineLevel()).toBe(4);
  });

  it('依目標等級與武器／防具選擇正確礦石與成功率', () => {
    expect(getRefineOreId('weapon', 1)).toBe(REFINE_ORE_IDS.phracon);
    expect(getRefineOreId('armor', 4)).toBe(REFINE_ORE_IDS.elunium);
    expect(getRefineOreId('weapon', 5)).toBe(REFINE_ORE_IDS.emveretarcon);
    expect(getRefineOreId('armor', 7)).toBe(REFINE_ORE_IDS.elunium);
    expect(getRefineOreId('weapon', 8)).toBe(REFINE_ORE_IDS.oridecon);
    expect(getRefineOreId('armor', 10)).toBe(REFINE_ORE_IDS.elunium);
    expect(getRefineSuccessRate(1)).toBe(100);
    expect(getRefineSuccessRate(4)).toBe(100);
    expect(getRefineSuccessRate(5)).toBe(90);
    expect(getRefineSuccessRate(10)).toBe(20);
  });

  it('精煉倍率與販售礦石折半返還公式正確', () => {
    expect(getRefineMultiplier(0)).toBeCloseTo(1, 6);
    expect(getRefineMultiplier(4)).toBeCloseTo(1.16, 6);
    expect(getRefineMultiplier(7)).toBeCloseTo(1.34, 6);
    expect(getRefineMultiplier(10)).toBeCloseTo(1.7, 6);
    // +1..+4: 4 * floor(15/2) = 28; +5: floor(40/2) = 20 -> 48
    expect(getRefineSellRefund('weapon', 5)).toBe(48);
    expect(getRefineSellRefund('armor', 5)).toBe(5 * Math.floor(getRefineOrePrice(985) / 2));
  });

  it('精煉嘗試為不可變純函式，失敗爆裝銷毀，滿級不可再精煉', () => {
    const inst = { uid: 'w-1', itemId: 1104, refine: 4, cards: [4305] as readonly (number | null)[] };
    const fail = attemptRefine(inst, () => 0.95); // +5 成功率 90% -> 失敗 -> 爆裝
    expect(fail.attempted).toBe(true);
    expect(fail.success).toBe(false);
    expect(fail.destroyed).toBe(true);
    expect(fail.toLevel).toBe(4);
    expect(fail.instance.cards).toEqual([]); // 卡片一併銷毀，不退回
    expect(inst.cards).toEqual([4305]); // 原輸入不可變
    expect(inst.refine).toBe(4);

    const pass = attemptRefine(inst, () => 0.1);
    expect(pass.success).toBe(true);
    expect(pass.destroyed).toBe(false);
    expect(pass.toLevel).toBe(5);
    expect(pass.instance.refine).toBe(5);
    expect(inst.refine).toBe(4);

    const maxed = { ...inst, refine: MAX_REFINE_LEVEL };
    expect(canRefineInstance(maxed)).toBe(false);
    expect(attemptRefine(maxed).attempted).toBe(false);
  });

  it('基礎攻防與精煉套用正確（含聖物 +1 階與防禦減傷公式）', () => {
    expect(defToDamageReduction(0)).toBe(0);
    expect(defToDamageReduction(100)).toBeCloseTo(0.5, 6);

    const armorRaw = computeRawBaseStats({ itemId: 2357, tier: 1, quality: 5 }); // Relic armor -> Tier 2 => 4 * 2 = 8
    expect(armorRaw.def).toBe(8);
    const armorRef = computeRefinedBaseStats({ itemId: 2357, tier: 1, quality: 5, refine: 10 });
    expect(armorRef.def).toBeCloseTo(13.6, 5);
  });
});

describe('裝備分數（GearScore）規則', () => {
  it('計算階級與品質基礎分（新手裝為 0）', () => {
    expect(scoreItemTierAndQuality({ itemId: 1101, tier: 1, quality: 0 })).toBe(0);
    expect(scoreItemTierAndQuality({ itemId: 1104, tier: 2, quality: 4 })).toBe(12);
  });

  it('依職業主軸給予對應權重，雙手武器套用 1.6x 補償且不計寶石', () => {
    const swordInst = {
      uid: 's-1',
      itemId: 1104,
      tier: 1,
      quality: 2,
      refine: 0,
      cards: [4001],
      affixes: [{ stat: 'str' as const, value: 3 }],
    };
    const meleeGs = scoreItemIntrinsic(swordInst, 'swordsman');
    const magicGs = scoreItemIntrinsic(swordInst, 'mage');
    expect(meleeGs).toBeGreaterThan(magicGs);

    const twoHandDef = Object.values(EQUIPMENT_CATALOG).find((d) => d.wtype === WeaponType.TwoHandSword);
    expect(twoHandDef).toBeDefined();
    const twoHandInst = {
      uid: 'th-1',
      itemId: twoHandDef!.id,
      tier: 1,
      quality: 2,
      refine: 0,
      cards: [],
    };
    const intrinsic = scoreItemIntrinsic(twoHandInst, 'knight');
    const total = calculateItemGearScore(twoHandInst, 'knight', {
      cardScoresSum: 10,
      jewelScoresSum: 15,
    });
    expect(total).toBe(Math.round((intrinsic + 10) * 1.6));
  });
});
