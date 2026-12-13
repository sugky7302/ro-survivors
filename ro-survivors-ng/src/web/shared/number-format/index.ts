export const NumberDisplay = {
  Compact: 'compact',
  Raw: 'raw',
} as const;

/** 選擇大型數值的顯示方式。 */
export type NumberDisplay = (typeof NumberDisplay)[keyof typeof NumberDisplay];

const THOUSAND = { divisor: 1_000, suffix: 'K' };
const MILLION = { divisor: 1_000_000, suffix: 'M' };
const BILLION = { divisor: 1_000_000_000, suffix: 'B' };
const integerFormat = new Intl.NumberFormat('en-US', { useGrouping: false, maximumFractionDigits: 0 });

/** 依整數絕對值與指定門檻縮寫，最多顯示兩位小數。預設門檻為十萬。 */
export function formatCompactNumber(
  value: number,
  display: NumberDisplay = 'compact',
  compactFrom = 100_000,
): string {
  if (!Number.isFinite(value)) return '0';
  const magnitude = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (display === NumberDisplay.Raw || magnitude < Math.max(THOUSAND.divisor, compactFrom)) {
    const rounded = Math.round(magnitude);
    if (rounded === 0) return '0';
    return sign + (rounded < 1e21 ? String(rounded) : integerFormat.format(rounded));
  }

  // 在原始數值的尺度比較進位門檻，避免先除再乘的浮點誤差。
  const unit = magnitude >= BILLION.divisor - 5_000 ? BILLION
    : magnitude >= MILLION.divisor - 5 ? MILLION
      : THOUSAND;
  const rounded = Math.round(magnitude / (unit.divisor / 100)) / 100;
  return sign + rounded + unit.suffix;
}
