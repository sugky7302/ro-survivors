import { describe, expect, it } from 'vitest';
import { hpBarLightness, hpBarTone } from './hp-bar-color';

describe('戰鬥 HUD 血條顏色（使用者 2026-12-08）', () => {
  it('50% 以上維持原作的藍色（hue 212、飽和 85）', () => {
    for (const ratio of [1, 0.9, 0.8, 0.6, 0.5]) {
      const tone = hpBarTone(ratio);
      expect(tone.h).toBe(212);
      expect(tone.s).toBe(85);
    }
  });

  it('亮度照原作 22 + 0.4×hp%', () => {
    expect(hpBarLightness(1)).toBe(62);
    expect(hpBarLightness(0.5)).toBe(42);
    expect(hpBarLightness(0.4)).toBe(38);
    expect(hpBarLightness(0)).toBe(22);
  });

  it('40% 是橘色（暖色相 25～40 度、高飽和）', () => {
    const tone = hpBarTone(0.4);
    expect(tone.h).toBeGreaterThanOrEqual(25);
    expect(tone.h).toBeLessThanOrEqual(40);
    expect(tone.s).toBe(92);
  });

  it('50% → 25% 由暖橘單調漸變到紅色', () => {
    expect(hpBarTone(0.499).h).toBe(45);
    expect(hpBarTone(0.25).h).toBe(0);
    let previous = hpBarTone(0.499).h;
    for (let ratio = 0.499; ratio >= 0.25; ratio -= 0.01) {
      const hue = hpBarTone(ratio).h;
      // 色相一路往紅走，每 1% 變化不超過 3 度，因此不會跳色。
      expect(hue).toBeLessThanOrEqual(previous);
      expect(previous - hue).toBeLessThanOrEqual(3);
      previous = hue;
    }
  });

  it('25% → 0% 維持紅色，只微調飽和度並持續變暗', () => {
    for (const ratio of [0.25, 0.2, 0.1, 0]) {
      expect(hpBarTone(ratio).h).toBe(0);
    }
    expect(hpBarTone(0.2).s).toBeGreaterThanOrEqual(88);
    expect(hpBarTone(0.2).s).toBeLessThanOrEqual(92);
    expect(hpBarTone(0.2).l).toBeLessThan(hpBarTone(0.25).l);
  });

  it('超出範圍或非數值時夾在 0..1', () => {
    expect(hpBarTone(-1).h).toBe(0);
    expect(hpBarTone(2).h).toBe(212);
    expect(hpBarTone(Number.NaN).h).toBe(0);
    expect(hpBarTone(Number.NaN).l).toBe(22);
  });
});
