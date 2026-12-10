import { describe, expect, it } from 'vitest';

import { QUALITY_ORDER, QUALITY_PALETTE_DARK, QUALITY_PALETTE_LIGHT, qualityColors } from './index';

/** 依 WCAG 2 計算兩個 sRGB 色碼的對比值。 */
function contrast(a: string, b: string): number {
  const lum = (hex: string): number => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

/** 將半透明品質底色疊在指定卡片底，回傳實際顯示色。 */
function composite(foreground: string, background: string, alpha: number): string {
  return '#' + [1, 3, 5].map((i) => {
    const front = Number.parseInt(foreground.slice(i, i + 2), 16);
    const back = Number.parseInt(background.slice(i, i + 2), 16);
    return Math.round(front * alpha + back * (1 - alpha)).toString(16).padStart(2, '0');
  }).join('');
}

describe('共用品質色票', () => {
  it('使用使用者指定的兩套文字色票', () => {
    expect(QUALITY_PALETTE_LIGHT).toEqual({
      poor: '#64748B', common: '#1E293B', uncommon: '#007A1C', rare: '#1D4ED8',
      epic: '#A335EE', legendary: '#C25100', artifact: '#8C4419', heirloom: '#0E7490',
    });
    expect(QUALITY_PALETTE_DARK).toEqual({
      poor: '#9D9D9D', common: '#FFFFFF', uncommon: '#1EFF00', rare: '#4D88FF',
      epic: '#C66BFF', legendary: '#FF8000', artifact: '#E6CC80', heirloom: '#00CCFF',
    });
    expect(QUALITY_ORDER).toEqual(['common', 'uncommon', 'rare', 'epic', 'legendary', 'artifact', 'heirloom']);
  });

  it('一般 DOM 色碼與 Three.js 固定深色值共用相同階級索引', () => {
    expect(qualityColors(-1)).toEqual({ hex: '#64748B', hexDark: '#9D9D9D', color: 0x9d9d9d });
    expect(qualityColors(0)).toEqual({ hex: '#1E293B', hexDark: '#FFFFFF', color: 0xffffff });
    expect(qualityColors(5)).toEqual({ hex: '#8C4419', hexDark: '#E6CC80', color: 0xe6cc80 });
    expect(qualityColors(6)).toEqual({ hex: '#0E7490', hexDark: '#00CCFF', color: 0x00ccff });
  });

  it('白色卡片、帶色面板、品質徽章與深色卡片都達 4.5:1', () => {
    // 徽章和帶色面板只有達不到門檻的組合使用派生色。
    const lightBadges = [
      ['#627188', '#f1f5f9'], ['#1e293b', '#f8fafc'], ['#007a1c', '#e6f9ec'], ['#1d4ed8', '#eff6ff'],
      ['#a335ee', '#faf5ff'], ['#bf5000', '#fff7ed'], ['#8c4419', '#fdf8f6'], ['#0e7490', '#ecfeff'],
    ];
    const panelInks = ['#617087', '#a034ea', '#ba4e00'];
    const darkBadgeTints = [
      ['#9d9d9d', .12], ['#ffffff', .1], ['#1eff00', .12], ['#4d88ff', .14],
      ['#a335ee', .15], ['#ff8000', .14], ['#e6cc80', .13], ['#00ccff', .13],
    ] as const;
    for (const text of Object.values(QUALITY_PALETTE_LIGHT)) expect(contrast(text, '#ffffff')).toBeGreaterThanOrEqual(4.5);
    for (const [text, background] of lightBadges) expect(contrast(text!, background!)).toBeGreaterThanOrEqual(4.5);
    for (const text of panelInks) expect(contrast(text, '#f0f3fa')).toBeGreaterThanOrEqual(4.5);
    for (const [i, text] of Object.values(QUALITY_PALETTE_DARK).entries()) {
      const [tint, alpha] = darkBadgeTints[i]!;
      expect(contrast(text, '#151c2d')).toBeGreaterThanOrEqual(4.5);
      expect(contrast(text, '#121418')).toBeGreaterThanOrEqual(4.5);
      expect(contrast(text, composite(tint, '#121418', alpha))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(text, composite(tint, '#13161d', alpha))).toBeGreaterThanOrEqual(4.5);
    }
  });
});
