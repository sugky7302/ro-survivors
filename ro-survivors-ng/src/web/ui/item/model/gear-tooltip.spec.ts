import { describe, expect, it } from 'vitest';
import {
  gearBaseStatsSummary, gearMetaText, gearSlotId, gearTooltipContent, type GearTooltipGear,
} from './gear-tooltip';

/** 最小可用的翻譯替身：直接回傳 key，方便斷言用了哪些 key。 */
const translate = (key: string, args?: Record<string, string | number>) =>
  args ? `${key}:${JSON.stringify(args)}` : key;

const detailFooter = { rows: [{ label: '空卡槽', shape: 'card', filled: false }], badge: 'GS 42' } as const;

const gear = {
  itemId: 1104, quality: 2, tier: 1, refine: 2, cards: [4001, null],
  affixes: [{ stat: 'luk', value: 1, source: 'fixed' }, { stat: 'agi', value: 1 }],
} satisfies GearTooltipGear;

describe('裝備提示共用建構器', () => {
  it('標頭帶名稱、品質、副標（品質 · 部位）與圖示', () => {
    const tip = gearTooltipContent({ gear, title: '短劍', detailFooter }, translate);
    expect(tip.title).toBe('短劍');
    expect(tip.quality).toBe(2);
    expect(tip.body?.gearItemId).toBe(1104);
    expect(tip.body?.subtitle).toBe('equipment.catalogText.t4cdc95fa0ba9 · equipment.slot.weapon');
  });

  it('屬性行保留 ◆／◇，且整份提示不使用項目符號', () => {
    const tip = gearTooltipContent({ gear, title: '短劍', detailFooter }, translate);
    expect(tip.body?.plainLines).toBe(true);
    const lines = tip.body?.lines ?? [];
    expect(lines[0]).toBe(gearBaseStatsSummary(gear));
    expect(lines.some((line) => line.startsWith('◆ '))).toBe(true);
    expect(lines.some((line) => line.startsWith('◇ '))).toBe(true);
    // 行首不能出現項目符號。
    expect(lines.every((line) => !line.startsWith('•'))).toBe(true);
  });

  it('將逐孔資訊與分數交給共用詳情底部', () => {
    const tip = gearTooltipContent({ gear, title: '短劍', detailFooter }, translate);
    expect(tip.body?.detailFooter).toEqual(detailFooter);
    expect(tip.body?.rows).toBeUndefined();
  });

  it('由裝備定義取得欄位代號與副標', () => {
    expect(gearSlotId({ itemId: 1104 })).toBe('weapon');
    expect(gearMetaText(gear, translate)).toBe('equipment.catalogText.t4cdc95fa0ba9 · Tier 1 · equipment.slot.weapon');
  });

  it.each([
    { quality: 5, tier: 1, affixTier: 3, limited: true },
    { quality: 5, tier: 2, affixTier: 5, limited: false },
    { quality: 4, tier: 1, affixTier: 3, limited: false },
    { quality: 5, tier: 1, affixTier: undefined, limited: false },
  ])('依實際詞綴階級及品質下限判定等級限制（%o）', ({ quality, tier, affixTier, limited }) => {
    const item = { ...gear, quality, tier, affixes: [{ stat: 'luk', value: 11, tier: affixTier }] };
    const body = gearTooltipContent({ gear: item, title: '短劍', detailFooter }, translate).body;
    expect(body?.note).toBe(limited ? 'equipment.tooltip.levelLimited' : undefined);
    expect(body?.lines?.join(' ')).not.toMatch(/\bT[1-7]\b/u);
  });

  it('只顯示資料庫中仍存在的效果 ID', () => {
    const item = { ...gear, quality: 4, gearEffects: ['vigil', 'removed_effect'] };
    const body = gearTooltipContent({ gear: item, title: '短劍', detailFooter }, translate).body;
    expect(body?.descriptions).toEqual([{
      label: 'equipment.equipEffect.vigil.name',
      description: 'equipment.equipEffect.vigil.desc',
      emphasized: false,
    }]);
    const legacyBody = gearTooltipContent({ gear, title: '短劍', detailFooter }, translate).body;
    expect(legacyBody?.descriptions).toBeUndefined();
  });

  it('鑄造裝備沿用目前精煉階級的八階品質名稱', () => {
    const poorGear = {
      itemId: 1104, quality: -1, tier: 1, refine: 0, cards: [],
      forge: { version: 1, startQuality: -1, failures: 0, rolls: [] },
    } as const;
    expect(gearTooltipContent({ gear: poorGear, title: '短劍', detailFooter }, translate).body?.subtitle)
      .toBe('equipment.forge.quality.poor · equipment.slot.weapon');
  });

  it('未鑄造的粗糙裝備使用粗糙標籤與色票索引', () => {
    const poorGear = { itemId: 1104, quality: -1, tier: 1, refine: 0, cards: [] } as const;
    const tip = gearTooltipContent({ gear: poorGear, title: '短劍', detailFooter }, translate);
    expect(tip.quality).toBe(-1);
    expect(tip.body?.subtitle).toBe('equipment.forge.quality.poor · equipment.slot.weapon');
  });
});
