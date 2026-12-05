// 來源：build/soul_linker-JI7_ZzFw.js 的 QY 與 aD()。
export const localeOptions = [
  { id: 'es', name: 'Español' },
  { id: 'en', name: 'English' },
  { id: 'zh-TW', name: '繁體中文' },
  { id: 'pt-BR', name: 'Português (BR)' },
  { id: 'ja', name: '日本語' },
] as const;

export type Locale = (typeof localeOptions)[number]['id'];
export const supportedLocales: readonly Locale[] = localeOptions.map(({ id }) => id);

export function isLocale(value: unknown): value is Locale {
  return localeOptions.some(({ id }) => id === value);
}

export function detectLocale(language = ''): Locale {
  const code = language.toLowerCase();
  if (code.startsWith('es')) return 'es';
  if (code.startsWith('zh')) return 'zh-TW';
  if (code.startsWith('pt')) return 'pt-BR';
  if (code.startsWith('ja')) return 'ja';
  return 'en';
}
