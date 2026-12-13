import localeFiles from '../../../../public/locales/index.json';
import type { LocaleCatalog } from './key-catalog';
import type { Locale } from './locale';

/** 第一段翻譯 key 對應的領域。 */
export type TranslationDomain = keyof typeof localeFiles;

const localeFolders: Record<Locale, string> = {
  es: 'es-es', en: 'en-us', 'zh-TW': 'zh-tw', 'pt-BR': 'pt-br', ja: 'ja-jp',
};

/** 載入同源語系檔的單一片段。缺檔或無效目錄可在下一次進入時重試。 */
async function loadLocaleFile(locale: Locale, file: string): Promise<LocaleCatalog> {
  const url = `locales/${localeFolders[locale]}/${file}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(8_000) });
  if (!response.ok) throw new Error(`語系檔 ${url} 傳回 HTTP ${response.status}。`);
  const data: unknown = await response.json();
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error(`語系檔 ${url} 的根節點必須是物件。`);
  return data as LocaleCatalog;
}

/** 平行載入領域的所有片段，並依子檔名還原第二段 key。 */
export async function loadLocaleDomain(locale: Locale, domain: TranslationDomain): Promise<LocaleCatalog> {
  const files = localeFiles[domain];
  const fragments = await Promise.all(files.map(async (file) => {
    const data = await loadLocaleFile(locale, file);
    const subkey = file.includes('/') ? file.slice(domain.length + 1, -'.json'.length) : undefined;
    return subkey ? { [subkey]: data } : data;
  }));
  return Object.assign(Object.create(null), ...fragments) as LocaleCatalog;
}
