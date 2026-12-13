import type { Locale } from './locale';

// 核心格式取自 ZY()。部分介面透過 main-B5fPZH1M.js 的 qs() 使用 en-US。
/** 分別選用核心數值與介面顯示的地區格式。 */
export function formatLocale(locale: Locale, variant: 'core' | 'interface' = 'core'): string {
  if (locale === 'es') return 'es-ES';
  if (locale === 'en') return variant === 'interface' ? 'en-US' : 'en-GB';
  return locale;
}

/** 依介面語系顯示帶正負號的數值。百分比以百分點傳入。 */
export function formatSignedStatValue(
  value: number, locale: Locale, unit?: 'percent' | 'meter', maximumFractionDigits = 0,
): string {
  return formatStatValue(value, locale, unit, { signDisplay: 'always', maximumFractionDigits });
}

/** 先以顯示精度取整前後值，再以相同精度計算差值。 */
export function roundStatComparison(before: number, after: number, fractionDigits = 0) {
  const scale = 10 ** fractionDigits;
  const beforeUnits = Math.sign(before) * Math.round(Math.abs(before) * scale);
  const afterUnits = Math.sign(after) * Math.round(Math.abs(after) * scale);
  return {
    before: beforeUnits / scale,
    after: afterUnits / scale,
    amount: (afterUnits - beforeUnits) / scale,
  };
}

/** 依目前語系格式化實際數值。百分比以百分點傳入。 */
export function formatStatValue(
  value: number, locale: Locale, unit?: 'percent' | 'meter', options: Intl.NumberFormatOptions = { maximumFractionDigits: 0 },
): string {
  const normalized = value === 0 ? 0 : value;
  if (unit === 'percent') {
    return new Intl.NumberFormat(formatLocale(locale, 'interface'), { ...options, style: 'percent' }).format(normalized / 100);
  }
  if (unit === 'meter') {
    return new Intl.NumberFormat(formatLocale(locale, 'interface'), { ...options, style: 'unit', unit: 'meter' }).format(normalized);
  }
  return new Intl.NumberFormat(formatLocale(locale, 'interface'), options).format(normalized);
}
