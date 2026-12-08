import type { Locale } from './locale';

// 核心格式取自 ZY()。部分介面透過 main-B5fPZH1M.js 的 qs() 使用 en-US。
export function formatLocale(locale: Locale, variant: 'core' | 'interface' = 'core'): string {
  if (locale === 'es') return 'es-ES';
  if (locale === 'en') return variant === 'interface' ? 'en-US' : 'en-GB';
  return locale;
}

/** 依介面語系顯示帶正負號的數值。百分比以百分點傳入。 */
export function formatSignedStatValue(
  value: number, locale: Locale, unit?: 'percent' | 'meter', maximumFractionDigits = 0,
): string {
  const normalized = value === 0 ? 0 : value;
  const options: Intl.NumberFormatOptions = { signDisplay: 'always', maximumFractionDigits };
  if (unit === 'percent') {
    return new Intl.NumberFormat(formatLocale(locale, 'interface'), { ...options, style: 'percent' }).format(normalized / 100);
  }
  if (unit === 'meter') {
    return new Intl.NumberFormat(formatLocale(locale, 'interface'), { ...options, style: 'unit', unit: 'meter' }).format(normalized);
  }
  return new Intl.NumberFormat(formatLocale(locale, 'interface'), options).format(normalized);
}
