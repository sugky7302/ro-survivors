import { describe, expect, it } from 'vitest';
import { gearBaseStatsSummary, gearMetaText, gearSlotId, gearTooltipContent } from './gear-tooltip';

/** 最小可用的翻譯替身：直接回傳 key，方便斷言用了哪些 key。 */
const translate = (key: string, args?: Record<string, string | number>) =>
  args ? `${key}:${JSON.stringify(args)}` : key;

const gear = {
  uid: 'g1', itemId: 1104, quality: 2, tier: 1, refine: 2, cards: [4001, null],
  affixes: [{ stat: 'luk', value: 1, source: 'fixed' }, { stat: 'agi', value: 1 }],
} as never;

describe('裝備提示共用建構器', () => {
  it('標頭帶名稱、品質、副標（品質 · Tier · 部位）與圖示', () => {
    const tip = gearTooltipContent({ gear, title: '短劍', icon: 'assets/item.png' }, translate);
    expect(tip.title).toBe('短劍');
    expect(tip.quality).toBe(2);
    expect(tip.body?.icon).toBe('assets/item.png');
    expect(tip.body?.subtitle).toBe('equipment.catalogText.t4cdc95fa0ba9 · Tier 1 · equipment.slot.weapon');
  });

  it('屬性行保留 ◆／◇，且整份提示不使用項目符號', () => {
    const tip = gearTooltipContent({ gear, title: '短劍' }, translate);
    expect(tip.body?.plainLines).toBe(true);
    const lines = tip.body?.lines ?? [];
    expect(lines[0]).toBe(gearBaseStatsSummary(gear));
    expect(lines.some((line) => line.startsWith('◆ '))).toBe(true);
    expect(lines.some((line) => line.startsWith('◇ '))).toBe(true);
    // 行首不能出現項目符號。
    expect(lines.every((line) => !line.startsWith('•'))).toBe(true);
  });

  it('提供分數與插槽資料時，以列顯示 GS、插槽與鑲嵌內容', () => {
    const tip = gearTooltipContent({
      gear, title: '短劍', score: 42, sockets: ['波利卡', null],
    }, translate);
    const rows = tip.body?.rows ?? [];
    expect(rows).toHaveLength(3);
    expect(rows[0]?.value).toBe('42');
    expect(rows[1]?.value).toBe('1/2');
    expect(rows[2]?.value).toBe('波利卡');
  });

  it('沒有鑲嵌內容時顯示「無」；未提供插槽時不顯示插槽列', () => {
    const empty = gearTooltipContent({ gear, title: '短劍', sockets: [null, null] }, translate);
    expect(empty.body?.rows?.at(-1)?.value).toBe('equipment.tooltip.empty');
    const noSockets = gearTooltipContent({ gear, title: '短劍' }, translate);
    expect(noSockets.body?.rows).toBeUndefined();
  });

  it('角色面板的孔位與分數標籤放在詳情底部，省略舊摘要', () => {
    const detailFooter = { rows: [], badge: 'GS 42' };
    const tip = gearTooltipContent({ gear, title: '短劍', score: 42, sockets: [null], detailFooter }, translate);
    expect(tip.body?.detailFooter).toEqual(detailFooter);
    expect(tip.body?.rows).toBeUndefined();
  });

  it('由裝備定義取得欄位代號與副標', () => {
    expect(gearSlotId({ itemId: 1104 })).toBe('weapon');
    expect(gearMetaText(gear, translate)).toContain('Tier 1 · equipment.slot.weapon');
  });

  it('鑄造裝備沿用目前精煉階級的八階品質名稱', () => {
    const poorGear = {
      itemId: 1104, quality: -1, tier: 1, refine: 0, cards: [],
      forge: { version: 1, startQuality: -1, failures: 0, rolls: [] },
    } as const;
    expect(gearTooltipContent({ gear: poorGear, title: '短劍' }, translate).body?.subtitle)
      .toBe('equipment.forge.quality.poor · Tier 1 · equipment.slot.weapon');
  });

  it('未鑄造的粗糙裝備使用粗糙標籤與色票索引', () => {
    const poorGear = { itemId: 1104, quality: -1, tier: 1, refine: 0, cards: [] } as const;
    const tip = gearTooltipContent({ gear: poorGear, title: '短劍' }, translate);
    expect(tip.quality).toBe(-1);
    expect(tip.body?.subtitle).toBe('equipment.forge.quality.poor · Tier 1 · equipment.slot.weapon');
  });
});
