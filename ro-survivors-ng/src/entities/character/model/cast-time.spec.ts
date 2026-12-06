import { describe, expect, it } from 'vitest';
import { castTimeSeconds, hasteFactor } from './cast-time';

describe('entities/character 詠唱時間（原作 VP / OP / sf）', () => {
  it('單體 2s、範圍 5s 依 DEX 減免與詠唱速率（Legacy Marina）', () => {
    // Legacy Marina：dex = 1、castHaste = 0（無裝備／天賦詠唱加速）
    expect(castTimeSeconds(2, 'single', 1, 0)).toBeCloseTo(1.98, 2);
    expect(castTimeSeconds(5, 'area', 1, 0)).toBeCloseTo(4.97, 2);
  });

  it('DEX 減免最低為 0（不會變成負數）', () => {
    expect(castTimeSeconds(2, 'single', 200, 0)).toBe(0);
    expect(castTimeSeconds(5, 'area', 200, 0)).toBe(0);
  });

  it('基礎秒數 0 直接回傳 0', () => {
    expect(castTimeSeconds(0, 'single', 1, 0)).toBe(0);
  });

  it('hasteFactor 為 1/(1+max(0,h))', () => {
    expect(hasteFactor(0)).toBe(1);
    expect(hasteFactor(1)).toBe(0.5);
    expect(hasteFactor(-1)).toBe(1);
  });
});
