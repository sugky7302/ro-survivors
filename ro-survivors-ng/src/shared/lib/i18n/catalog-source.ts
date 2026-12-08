import { isTranslationKey, readTranslation, type LocaleCatalog } from './key-catalog';

/**
 * 供舊版目錄查找介面取得來源字串。語系目錄以 catalogSource 保存來源，
 * 即使來源與現行譯名不同，也能繼續透過既有語境翻譯或比對。
 */
export function restoreCatalogSource<T>(value: T, domain: string, catalog: LocaleCatalog): T {
  /** 遞迴還原有登錄來源的顯示欄位，並保留識別碼和已遷移的介面 key。 */
  function restore(entry: unknown): unknown {
    if (typeof entry === 'string' && entry.startsWith(domain + '.') && isTranslationKey(entry)) {
      const localPath = entry.slice(entry.indexOf('.') + 1);
      return readTranslation(catalog, `catalogSource.${localPath}`) ?? entry;
    }
    if (Array.isArray(entry)) return entry.map(restore);
    if (entry !== null && typeof entry === 'object') {
      return Object.fromEntries(Object.entries(entry).map(([key, child]) => [key, restore(child)]));
    }
    return entry;
  }
  return restore(value) as T;
}
