// 來源：build/soul_linker-JI7_ZzFw.js 的 QY 與 aD()。
export const localeOptions = [
  { id: 'es', name: 'Español' },
  { id: 'en', name: 'English' },
  { id: 'zh-TW', name: '繁體中文' },
  { id: 'pt-BR', name: 'Português (BR)' },
  { id: 'ja', name: '日本語' },
] as const;

/** 僅接受本機翻譯目錄支援的語系識別碼。 */
export type Locale = (typeof localeOptions)[number]['id'];
export const supportedLocales: readonly Locale[] = localeOptions.map(({ id }) => id);

/** 傳回設定與介面目前支援的語系 ID。 */
export function isLocale(value: unknown): value is Locale {
  return localeOptions.some(({ id }) => id === value);
}

export const DEFAULT_LOCALE: Locale = 'zh-TW';

/** 依既有 ID 或語系目錄名稱換回介面與存檔使用的 ID。 */
export function resolveLocale(value: unknown): Locale | undefined {
  if (isLocale(value)) return value;
  if (typeof value !== 'string') return undefined;
  switch (value.toLowerCase()) {
    case 'es-es': return 'es';
    case 'en-us': return 'en';
    case 'zh-tw': return 'zh-TW';
    case 'pt-br': return 'pt-BR';
    case 'ja-jp': return 'ja';
    default: return undefined;
  }
}

/** 將瀏覽器語言轉成支援的語系 ID。 */
export function detectLocale(language = ''): Locale {
  const code = language.toLowerCase();
  if (code.startsWith('es')) return 'es';
  if (code.startsWith('zh')) return 'zh-TW';
  if (code.startsWith('pt')) return 'pt-BR';
  if (code.startsWith('ja')) return 'ja';
  return 'en';
}

/** 將既有的語系與資料 ID 轉為 key 的 camelCase 片段。 */
export function localeKeySegment(id: string): string {
  return id.toLowerCase().replace(/[-_]([a-z0-9])/g, (_, letter: string) => letter.toUpperCase());
}
