import { formatTranslation, type Translator } from './catalog';

/** 支援 camelCase 與數字 ID 的多層翻譯目錄。 */
export interface LocaleCatalog {
  readonly [segment: string]: LocaleCatalog | string;
}

const keyPattern = /^[a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9]+)+$/;

/** 辨識多層翻譯 key，讓遷移中的原文照原字典查找。 */
export function isTranslationKey(key: string): boolean {
  return keyPattern.test(key);
}

/** 逐層查找 JSON 自有欄位。只有字串是可顯示的譯文。 */
export function readTranslation(catalog: LocaleCatalog, key: string): string | undefined {
  let value: string | LocaleCatalog = catalog;
  for (const segment of key.split('.')) {
    if (typeof value !== 'object' || value === null || !Object.hasOwn(value, segment)) return undefined;
    value = value[segment];
  }
  return typeof value === 'string' && value.trim() ? value : undefined;
}

/** 依目前語系、繁中及原 key 的順序查找，保留原文翻譯相容層。 */
export function createKeyTranslator(
  current: LocaleCatalog,
  fallback: LocaleCatalog,
  legacy: Translator,
  missing?: (key: string) => void,
): Translator {
  const warned = new Set<string>();
  return (key, args) => {
    if (!isTranslationKey(key)) return legacy(key, args);
    const text = readTranslation(current, key) ?? readTranslation(fallback, key);
    if (text !== undefined) return formatTranslation(text, args);
    if (missing && !warned.has(key)) {
      warned.add(key);
      missing(key);
    }
    return key;
  };
}
