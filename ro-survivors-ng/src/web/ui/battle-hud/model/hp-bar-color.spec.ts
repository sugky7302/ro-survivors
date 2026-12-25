import { describe, expect, it } from 'vitest';
import { avatarHpBarTone, hpBarTone, playerBarSegments } from './hp-bar-color';

describe('玩家血條顏色與護盾', () => {
  it.each([
    [1, { h: 140, s: 88, l: 56 }],
    [0.75, { h: 123.75, s: 88, l: 54.75 }],
    [0.6, { h: 114, s: 88, l: 54 }],
    [0.5, { h: 53, s: 100, l: 54 }],
  ])('生命比例 %s 使用鮮綠至亮黃的色調', (ratio, tone) => {
    expect(hpBarTone(ratio)).toEqual(tone);
  });

  it('半血至四分之一血之間經橘色銜接亮紅', () => {
    const tone = hpBarTone(0.35);
    expect(tone.h).toBeCloseTo(21.2);
    expect(tone.s).toBe(100);
    expect(tone.l).toBeCloseTo(58.8);
  });

  it('四分之一血與更低血量使用亮紅', () => {
    expect(hpBarTone(0.25)).toEqual({ h: 0, s: 100, l: 62 });
    expect(hpBarTone(0)).toEqual({ h: 0, s: 100, l: 62 });
  });

  it('頭像滿血時保留腳下血條的色相與飽和度，逐漸加深八個亮度百分點', () => {
    expect(avatarHpBarTone(1)).toEqual({ ...hpBarTone(1), l: 48 });
    expect(avatarHpBarTone(0.875)).toEqual({ ...hpBarTone(0.875), l: hpBarTone(0.875).l - 4 });
    expect(avatarHpBarTone(0.751).l).toBeCloseTo(hpBarTone(0.751).l, 3);
    for (const ratio of [0.75, 0.6, 0.5, 0.35, 0.25, 0.18]) {
      expect(avatarHpBarTone(ratio)).toEqual(hpBarTone(ratio));
    }
  });

  it('只有護盾時將護盾貼齊血條起點', () => {
    expect(playerBarSegments(0, 100, 40)).toEqual({ hp: 0, shield: 40 });
  });

  it('滿血與護盾超過上限時等比佔滿血條', () => {
    expect(playerBarSegments(100, 100, 25)).toEqual({ hp: 80, shield: 20 });
    expect(playerBarSegments(15, 100, 25)).toEqual({ hp: 15, shield: 25 });
  });
});
