import { describe, expect, it } from 'vitest';
import { compactRange } from './forge-range';

const join = (min: string, max: string) => `${min} ～ ${max}`;

describe('compactRange', () => {
  it('名稱在前或在後都只顯示一次', () => {
    expect(compactRange('火 傷害 +8%', '火 傷害 +10%', join)).toBe('火 傷害 +8% ～ +10%');
    expect(compactRange('+5% 暴擊傷害', '+6% 暴擊傷害', join)).toBe('+5% ～ +6% 暴擊傷害');
    expect(compactRange('+1.5 AGI', '+2 AGI', join)).toBe('+1.5 ～ +2 AGI');
  });

  it('上下限相同時只列一次，名稱含數字時保留完整文字', () => {
    expect(compactRange('+5 AGI', '+5 AGI', join)).toBe('+5 AGI');
    expect(compactRange('+1 每 5 秒', '+2 每 5 秒', join)).toBe('+1 每 5 秒 ～ +2 每 5 秒');
  });
});
