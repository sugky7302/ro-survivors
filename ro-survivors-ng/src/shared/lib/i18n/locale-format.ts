import type { Locale } from './locale';

// 核心格式取自 ZY()。部分介面透過 main-B5fPZH1M.js 的 qs() 使用 en-US。
export function formatLocale(locale: Locale, variant: 'core' | 'interface' = 'core'): string {
  if (locale === 'es') return 'es-ES';
  if (locale === 'en') return variant === 'interface' ? 'en-US' : 'en-GB';
  return locale;
}
