import { describe, expect, it } from 'vitest';
import { localeFixtureTranslator } from '@web/adapters/locale/testing';
import { buildGearAffixLines, gearAffixOrder, formatGearStatEffect } from '@web/ui/item';
import {
  formatItemDisplayName, getGearStatEffects, getRareImplicitEffects, RARE_IMPLICIT_MAP, ForgeQuality,
  FORGE_QUALITIES, FORGE_RANDOM_STATS, materializeForge,
} from '@game/equipment';
import { RARITIES, getRarityByIndex, getRarityHexColor } from '@web/shared/rarity';
import { ITEM_TIERS } from '@game/items';

describe('裝備名稱、色票與詞綴顯示', () => {
  it('沿用品質色票和稀有度的索引邊界', () => {
    // hex 給淺底介面，color 給 3D 場景（取深色色票）。
    expect(RARITIES.map(({ hex, color }) => [hex, color])).toEqual([
      ['#1E293B', 0xffffff], ['#007A1C', 0x1eff00], ['#1D4ED8', 0x4d88ff],
      ['#A335EE', 0xc66bff], ['#C25100', 0xff8000], ['#8C4419', 0xe6cc80],
    ]);
    expect(getRarityByIndex(-1)).toBe(RARITIES[0]);
    expect(getRarityByIndex(NaN)).toBe(RARITIES[0]);
    expect(getRarityByIndex(2.9)).toBe(RARITIES[2]);
    expect(getRarityHexColor(99)).toBe(RARITIES[5].hex);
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
      { text: '+1.2% equipment.affix.crit', source: 'random' },
      { text: '+0.1 equipment.affix.regen', source: 'random' },
      { text: '+0.4 equipment.affix.armor', source: 'random' },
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
      const lines = buildGearAffixLines({ itemId, tier }, (key) => key);
      // 內建詞條會和目錄詞條一起排序，逐筆核對以涵蓋重複效果。
      for (const { stat, value } of effects) {
        const expected = formatGearStatEffect(stat, value, key => key);
        const index = lines.findIndex(line => line.source === 'fixed' && line.text === expected);
        expect(index).toBeGreaterThanOrEqual(0);
        expect(Number(expected.match(/^\+([\d.]+)/)?.[1])).toBeGreaterThan(0);
        lines.splice(index, 1);
      }
    }
  });

  it('依詞綴版本顯示隱性暴擊傷害', () => {
    expect(buildGearAffixLines({ itemId: 1110, tier: 2, affixPoolRules: 1 }, (key) => key))
      .toContainEqual({ source: 'fixed', text: '+7.2% equipment.affix.critMult' });
  });

  it.each(Object.values(ForgeQuality))('品質 %s 各階最低擲值都能顯示並保留來源順序', (quality) => {
    const { fixed, random } = FORGE_QUALITIES[quality];
    const rolls = FORGE_RANDOM_STATS.slice(0, random)
      .map((stat) => ({ stat, tierRoll: 0, valueRoll: 0 }));
    for (const { tier } of ITEM_TIERS) {
      const base = { itemId: 2104, tier, uid: 'minimum', cards: [] };
      const gear = materializeForge(base, 0, { version: 1, startQuality: quality, failures: 0, rolls });
      const lines = buildGearAffixLines(gear, (key) => key);
      expect(lines.every(({ text }) => Number(text.match(/^\+([\d.]+)/)?.[1]) > 0)).toBe(true);
      expect(lines.map(({ source }) => source)).toEqual([
        ...Array(fixed).fill('fixed'),
        ...Array(rolls.length).fill('random'),
      ]);
    }
  });
});

it('指定技能的裝備詞條顯示技能名稱和等級加值', () => {
  const gear = {
    uid: 'drop', itemId: 1604, quality: 3, tier: 3, refine: 8, cards: [],
    affixes: [{ stat: 'skillLevel', value: 1, skill: 'lightning' }],
  } as const;
  expect(buildGearAffixLines(gear, (key, args) =>
    key === 'equipment.affix.skillLevel' ? String(args?.['skill']) + ' +1' : key))
    .toContainEqual({ source: 'random', text: 'skill.lightning.name +1' });
});

it('固定與隨機分別穩定排序，保留同順位數值與原始欄位', () => {
  const affixes = Object.freeze([
    { stat: 'armor', value: 4 }, { stat: 'hp', value: 30 },
    { stat: 'crit', value: 0.02 }, { stat: 'str', value: 1 },
    { stat: 'crit', value: 0.03 }, { stat: 'crit', value: 0.01 },
  ]);
  const qualityUpgrade = { version: 1, fixedCount: 2, randomCount: 4, socketQuality: 0 } as const;
  expect(buildGearAffixLines({ itemId: 2301, affixes, qualityUpgrade }, key => key)).toEqual([
    { source: 'fixed', text: '+30 equipment.affix.hp' },
    { source: 'fixed', text: '+4 equipment.affix.armor' },
    { source: 'random', text: '+1 attribute.stat.str' },
    { source: 'random', text: '+2% equipment.affix.crit' },
    { source: 'random', text: '+3% equipment.affix.crit' },
    { source: 'random', text: '+1% equipment.affix.crit' },
  ]);
});

it('元素傷害與抗性各按元素排列，別名同順位，未知鍵排最後', () => {
  expect(gearAffixOrder('skillElement', 'water')).toBe(gearAffixOrder('damage_water'));
  expect(gearAffixOrder('dodge')).toBe(gearAffixOrder('flee'));
  const stats = ['str', 'attackRate', 'critChance', 'echoRate', 'pierce', 'shape_magic',
    'damage_fire', 'damage_water', 'shape_area', 'skillLevel', 'skill', 'more_area',
    'maxHp', 'armor', 'resist_fire', 'resist_water', 'spd', 'discovery', 'unknown'];
  const ranks = stats.map(stat => gearAffixOrder(stat));
  expect(ranks.every((rank, i) => i === 0 || rank > ranks[i - 1])).toBe(true);
});
