import { describe, expect, it } from 'vitest';

import { QUALITY_ORDER, QUALITY_PALETTE, qualityColors } from './index';

describe('共用品質色票', () => {
  it('保留使用者指定的八個原色與階級順序', () => {
    expect(QUALITY_PALETTE).toEqual({
      poor: '#9D9D9D', common: '#FFFFFF', uncommon: '#1EFF00', rare: '#0070DD',
      epic: '#A335EE', legendary: '#FF8000', artifact: '#E6CC80', heirloom: '#00CCFF',
    });
    expect(QUALITY_ORDER).toEqual(['common', 'uncommon', 'rare', 'epic', 'legendary', 'artifact', 'heirloom']);
    expect(qualityColors(-1)).toEqual({ hex: '#9D9D9D', color: 0x9d9d9d });
    expect(qualityColors(0)).toEqual({ hex: '#FFFFFF', color: 0xffffff });
    expect(qualityColors(5)).toEqual({ hex: '#E6CC80', color: 0xe6cc80 });
    expect(qualityColors(6)).toEqual({ hex: '#00CCFF', color: 0x00ccff });
  });

  it('所有階級的 CSS 色碼與 Three.js 數值描述同一個 sRGB 顏色', () => {
    const values = ['9d9d9d', 'ffffff', '1eff00', '0070dd', 'a335ee', 'ff8000', 'e6cc80', '00ccff'];
    for (const [index, value] of values.entries()) {
      expect(qualityColors(index - 1)).toEqual({ hex: '#' + value.toUpperCase(), color: Number.parseInt(value, 16) });
    }
  });
});
