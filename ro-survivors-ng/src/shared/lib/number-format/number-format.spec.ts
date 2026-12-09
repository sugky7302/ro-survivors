import { describe, expect, it } from 'vitest';
import { formatCompactNumber } from './index';

describe('數字顯示', () => {
  it.each([
    [9_999, '9999'], [12_345, '12345'], [99_999, '99999'], [100_000, '100K'], [123_456, '123.46K'],
    [999_994, '999.99K'], [999_995, '1M'], [999_999, '1M'], [1_000_000, '1M'],
    [1_200_000, '1.2M'], [999_995_000, '1B'], [3_000_000_000, '3B'],
    [-12_345, '-12345'], [-123_456, '-123.46K'], [-999_999, '-1M'], [-4.5, '-5'], [-0.1, '0'],
    [NaN, '0'], [Infinity, '0'],
  ])('將 %s 顯示為 %s', (value, expected) => {
    expect(formatCompactNumber(value)).toBe(expected);
  });

  it('原始數字模式四捨五入為完整整數', () => {
    expect(formatCompactNumber(-999_994.5, 'raw')).toBe('-999995');
    expect(formatCompactNumber(3e21, 'raw')).toBe('3000000000000000000000');
  });
});
