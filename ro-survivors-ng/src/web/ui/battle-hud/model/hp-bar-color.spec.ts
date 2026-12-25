import { describe, expect, it } from 'vitest';
import { hpBarTone, playerBarSegments } from './hp-bar-color';

describe('玩家血條顏色與護盾', () => {
  it.each([
    [1, { h: 140, s: 88, l: 56 }],
    [0.75, { h: 176, s: 86.5, l: 55 }],
    [0.5, { h: 212, s: 85, l: 54 }],
  ])('生命比例 %s 使用鮮綠至亮藍的色調', (ratio, tone) => {
    expect(hpBarTone(ratio)).toEqual(tone);
  });

  it('半血以下沿用暖色', () => {
    expect(hpBarTone(0.45)).toEqual({ h: 32.8, s: 100, l: 54.4 });
  });

  it('四分之一血與更低血量使用亮紅', () => {
    expect(hpBarTone(0.3)).toEqual({ h: 17.2, s: 100, l: 55.6 });
    expect(hpBarTone(0.25)).toEqual({ h: 0, s: 100, l: 62 });
    expect(hpBarTone(0)).toEqual({ h: 0, s: 100, l: 62 });
  });

  it('只有護盾時將護盾貼齊血條起點', () => {
    expect(playerBarSegments(0, 100, 40)).toEqual({ hp: 0, shield: 40 });
  });

  it('滿血與護盾超過上限時等比佔滿血條', () => {
    expect(playerBarSegments(100, 100, 25)).toEqual({ hp: 80, shield: 20 });
    expect(playerBarSegments(15, 100, 25)).toEqual({ hp: 15, shield: 25 });
  });
});
