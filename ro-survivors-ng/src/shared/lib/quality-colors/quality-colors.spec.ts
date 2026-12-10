import { describe, expect, it } from 'vitest';

import { QUALITY_ORDER, QUALITY_PALETTE_DARK, QUALITY_PALETTE_LIGHT, qualityColors } from './index';

/** 依 WCAG 2 計算兩個 sRGB 色碼的對比值。 */
function contrast(a: string, b: string): number {
  const lum = (hex: string): number => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

describe('共用品質色票', () => {
  it('使用使用者指定的淺色與深色兩套色票', () => {
    expect(QUALITY_PALETTE_LIGHT).toEqual({
      poor: '#64748B', common: '#000000', uncommon: '#1EFF00', rare: '#1D4ED8',
      epic: '#A335EE', legendary: '#BF642F', artifact: '#CEBC86', heirloom: '#0E7490',
    });
    expect(QUALITY_PALETTE_DARK).toEqual({
      poor: '#8E9BAE', common: '#E2E8F0', uncommon: '#34D399', rare: '#38BDF8',
      epic: '#C084FC', legendary: '#FB923C', artifact: '#E5C07B', heirloom: '#22D3EE',
    });
    expect(QUALITY_ORDER).toEqual(['common', 'uncommon', 'rare', 'epic', 'legendary', 'artifact', 'heirloom']);
  });

  it('DOM 取淺色色碼，Three.js 取深色色票的數值', () => {
    expect(qualityColors(-1)).toEqual({ hex: '#64748B', hexDark: '#8E9BAE', color: 0x8e9bae });
    expect(qualityColors(0)).toEqual({ hex: '#000000', hexDark: '#E2E8F0', color: 0xe2e8f0 });
    expect(qualityColors(5)).toEqual({ hex: '#CEBC86', hexDark: '#E5C07B', color: 0xe5c07b });
    expect(qualityColors(6)).toEqual({ hex: '#0E7490', hexDark: '#22D3EE', color: 0x22d3ee });
  });

  it('兩套色票在各自底色上的文字對比足以閱讀', () => {
    // 使用者於 2026-12-10 指定試用魔獸世界品質色：優秀、傳說、神器在淺底的對比
    // 低於 4.5，暫列為例外，試用後再決定是否調深。其餘品質維持 4.2 下限。
    const trialLowContrast = new Set<string>(['uncommon', 'legendary', 'artifact']);
    for (const [name, hex] of Object.entries(QUALITY_PALETTE_LIGHT)) {
      if (trialLowContrast.has(name)) continue;
      expect(contrast(hex, '#F0F3FA')).toBeGreaterThanOrEqual(4.2);
    }
    for (const hex of Object.values(QUALITY_PALETTE_DARK)) expect(contrast(hex, '#151C2D')).toBeGreaterThanOrEqual(4.5);
  });

});
