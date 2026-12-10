import { localeFixtureTranslator } from '@shared/lib/i18n/testing';
import { describe, expect, it } from 'vitest';

import {
    EQUIPMENT_CATALOG,
    EQUIPMENT_SLOTS,
    ITEM_TIERS,
    MAX_REFINE_LEVEL,
    RARE_IMPLICIT_DEFINITIONS,
    RARE_IMPLICIT_MAP,
    RARITIES,
    REFINE_ORE_IDS,
    RELIC_ITEM_IDS,
    attemptRefine,
    buildGearAffixLines,
    calculateItemGearScore,
    canEquipInSlot,
    canRefineInstance,
    computeRawBaseStats,
    computeRefinedBaseStats,
    defToDamageReduction,
    formatItemDisplayName,
    getAffixStatEffects,
    getBaseAffixSlotCount,
    getCardSlotCount,
    getEquipmentById,
    getGearStatEffects,
    getOffensiveAffixPool,
    getRareImplicitEffects,
    getRefineKind,
    getRefineMultiplier,
    getRefineOreId,
    getRefineSellRefund,
    getRefineSuccessRate,
    getSafeRefineLevel,
    isRelicItem,
    isTwoHandedWeapon,
    isValidGearInstance,
    rollRarityIndex,
    scoreItemIntrinsic,
    scoreItemTierAndQuality,
} from '../index';

describe('entities/item 靜態資料完整性', () => {
  it('包含完整 306 件裝備、10 個裝備欄、6 階稀有度與 6 件聖物', () => {
    expect(Object.keys(EQUIPMENT_CATALOG)).toHaveLength(306);
    expect(EQUIPMENT_SLOTS).toHaveLength(10);
    expect(RARITIES).toHaveLength(6);
    // hex 給淺底介面，color 給 3D 場景（取深色色票）。
    expect(RARITIES.map(({ hex, color }) => [hex, color])).toEqual([
      ['#000000', 0xe2e8f0], ['#1EFF00', 0x34d399], ['#1D4ED8', 0x38bdf8],
      ['#A335EE', 0xc084fc], ['#BF642F', 0xfb923c], ['#CEBC86', 0xe5c07b],
    ]);
    expect(RELIC_ITEM_IDS.size).toBe(6);
    expect(Object.keys(RARE_IMPLICIT_DEFINITIONS)).toHaveLength(27);
    expect(Object.keys(RARE_IMPLICIT_MAP)).toHaveLength(221);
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

describe('entities/item 裝備規則', () => {
  it('正確判定裝備欄位相容性（含 acc1 / acc2）', () => {
    const megingjard = getEquipmentById(2629);
    expect(canEquipInSlot(megingjard, 'acc1')).toBe(true);
    expect(canEquipInSlot(megingjard, 'acc2')).toBe(true);
    expect(canEquipInSlot(megingjard, 'armor')).toBe(false);
  });

  it('正確判定單手與雙手武器', () => {
    const sword = getEquipmentById(1104); // 單手劍
    const twoHand = Object.values(EQUIPMENT_CATALOG).find((d) => d.wtype === '양손검');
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

  it('格式化裝備名稱（含精煉與最高主屬性後綴）', () => {
    expect(
      formatItemDisplayName({
        itemId: 1104,
        refine: 7,
        affixes: [
          { stat: 'agi', value: 2 },
          { stat: 'str', value: 4 },
        ],
      }, localeFixtureTranslator('es')),
    ).toBe('+7 Falchion of Strength');
  });

  it('格式化裝備名稱遵守原作 WY 五語系組字規則（基礎名及後綴使用同語系）', () => {
    const affixes: readonly { stat: 'str'; value: number }[] = [{ stat: 'str', value: 4 }];
    const locales = [
      { locale: 'es', base: 'Falchion', suffix: 'of Strength', expected: 'Falchion of Strength' },
      { locale: 'en', base: 'Falchion', suffix: 'of Strength', expected: 'Falchion of Strength' },
      { locale: 'zh-TW', base: '圓月刀', suffix: '力量之', expected: '力量之圓月刀' },
      { locale: 'pt-BR', base: 'Alfanje', suffix: 'da Força', expected: 'Alfanje da Força' },
      { locale: 'ja', base: 'ファルシオン', suffix: '(力)', expected: 'ファルシオン(力)' },
    ] as const;
    for (const c of locales) {
      const translate = localeFixtureTranslator(c.locale);
      const noRefine = formatItemDisplayName({ itemId: 1104, affixes }, translate, c.locale);
      expect(noRefine).toBe(c.expected);
      const withRefine = formatItemDisplayName({ itemId: 1104, refine: 3, affixes }, translate, c.locale);
      expect(withRefine).toBe(`+3 ${c.expected}`);
    }
  });

  it('無主屬性詞綴時只回傳基礎名稱（含精煉前綴，對應 WY 的 e 為空分支）', () => {
    const translate = localeFixtureTranslator('zh-TW');
    expect(formatItemDisplayName({ itemId: 1104, refine: 5, affixes: [] }, translate, 'zh-TW')).toBe(
      '+5 圓月刀',
    );
    expect(formatItemDisplayName({ itemId: 1104, affixes: undefined }, translate, 'zh-TW')).toBe('圓月刀');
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

  it('T1 優秀粉紗髮圈的內建冷卻縮減顯示實際點數', () => {
    const gear = { itemId: 2250, tier: 1, quality: 1, refine: 0, affixes: [{ stat: 'vit', value: 1 }] };
    const haste = getGearStatEffects(gear).find((effect) => effect.stat === 'haste')?.value;
    expect(haste).toBe(0.01);
    expect(buildGearAffixLines(gear, localeFixtureTranslator('zh-TW'))).toEqual([
      { text: '+1 冷卻縮減', source: 'fixed' },
      { text: '+1 VIT', source: 'random' },
    ]);
  });

  it('目錄自帶的效果屬於固定屬性', () => {
    const lines = buildGearAffixLines({ itemId: 1124 }, (key) => key);
    expect(lines).toContainEqual({ text: 'equipment.1124.effect.1', source: 'fixed' });
  });

  it('精煉後的內建與隨機冷卻縮減只在顯示時取一位小數', () => {
    const gear = { itemId: 2250, tier: 1, refine: 3, affixes: [{ stat: 'cd', value: 0.02 }] };
    expect(getGearStatEffects(gear).map(({ value }) => value)).toEqual([0.01 * 1.12, 0.02 * 1.12]);
    expect(buildGearAffixLines(gear, localeFixtureTranslator('zh-TW'))).toEqual([
      { text: '+1.1 冷卻縮減', source: 'fixed' },
      { text: '+2.2 冷卻縮減', source: 'random' },
    ]);
  });

  it('護甲、生命恢復與百分比詞條保留有效小數', () => {
    const gear = {
      itemId: 2301, refine: 0,
      affixes: [{ stat: 'armor', value: 0.4 }, { stat: 'regen', value: 0.1 }, { stat: 'crit', value: 0.012 }],
    };
    expect(buildGearAffixLines(gear, (key) => key)).toEqual([
      { text: '+0.4 equipment.affix.armor', source: 'random' },
      { text: '+0.1 equipment.affix.regen', source: 'random' },
      { text: '+1.2% equipment.affix.crit', source: 'random' },
    ]);
  });

  it.each([
    [0.0112, '+1.1%'],
    [0.02, '+2%'],
    [0.0005, '+0.1%'],
    [0.0001, '+0.1%'],
    [0, '+0%'],
  ])('暴擊詞綴 %s 顯示 %s，戰鬥維持完整精度', (value, display) => {
    const gear = { itemId: 2301, affixes: [{ stat: 'crit', value }] };
    expect(buildGearAffixLines(gear, (key) => key)).toContainEqual({
      text: `${display} equipment.affix.crit`, source: 'random',
    });
    expect(getGearStatEffects(gear)).toContainEqual({ stat: 'critChance', value });
  });

  it('精煉後的主屬性、整數 HP 和護甲不添加小數尾零', () => {
    const gear = {
      itemId: 2301, refine: 3,
      affixes: [{ stat: 'str', value: 3 }, { stat: 'hp', value: 25 }, { stat: 'armor', value: 25 }],
    };
    expect(buildGearAffixLines(gear, (key) => key)).toEqual([
      { text: '+3 attribute.stat.str', source: 'random' },
      { text: '+28 equipment.affix.hp', source: 'random' },
      { text: '+28 equipment.affix.armor', source: 'random' },
    ]);
  });

  it.each(ITEM_TIERS)('T$tier 所有稀有內建詞條實際值與顯示值均非零', ({ tier }) => {
    for (const itemId of Object.keys(RARE_IMPLICIT_MAP).map(Number)) {
      const effects = getRareImplicitEffects(itemId, tier);
      expect(effects.length).toBeGreaterThan(0);
      expect(effects.every(({ value }) => value > 0)).toBe(true);
      const lines = buildGearAffixLines({ itemId, tier }, (key) => key).slice(-effects.length);
      expect(lines).toHaveLength(effects.length);
      expect(lines.every(({ source }) => source === 'fixed')).toBe(true);
      expect(lines.every(({ text }) => Number(text.match(/^\+([\d.]+)/)?.[1]) > 0)).toBe(true);
    }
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

describe('entities/item 精煉與基礎數值規則', () => {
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
    expect(getRefineOreId('armor', 4)).toBe(REFINE_ORE_IDS.phracon);
    expect(getRefineOreId('weapon', 5)).toBe(REFINE_ORE_IDS.emveretarcon);
    expect(getRefineOreId('armor', 7)).toBe(REFINE_ORE_IDS.emveretarcon);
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
    expect(defToDamageReduction(80)).toBeCloseTo(0.5, 6);

    const armorRaw = computeRawBaseStats({ itemId: 2357, tier: 1, quality: 5 }); // Relic armor -> Tier 2 => 4 * 2 = 8
    expect(armorRaw.def).toBe(8);
    const armorRef = computeRefinedBaseStats({ itemId: 2357, tier: 1, quality: 5, refine: 10 });
    expect(armorRef.def).toBeCloseTo(13.6, 5);
  });
});

describe('entities/item 裝備分數（GearScore）規則', () => {
  it('計算階級與品質基礎分（新手裝為 0）', () => {
    expect(scoreItemTierAndQuality({ itemId: 1101, tier: 1, quality: 0 })).toBe(0);
    expect(scoreItemTierAndQuality({ itemId: 1104, tier: 2, quality: 4 })).toBe(12);
  });

  it('依職業主軸給予對應權重，雙手武器套用 1.6x 補償且寶石於補償後加總', () => {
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

    const twoHandDef = Object.values(EQUIPMENT_CATALOG).find((d) => d.wtype === '양손검');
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
    expect(total).toBe(Math.round((intrinsic + 10) * 1.6) + 15);
  });
});
