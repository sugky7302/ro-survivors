import { terms as spanishTerms, translations as spanishTranslations } from './data/es';
import { recoveredTranslations as recoveredSpanish } from './data/recovered-es';
import type { Locale } from './locale';

export type TranslationArgs = Readonly<Record<string, string | number>>;
export type TranslationCatalog = Readonly<Record<string, string>>;
export type Translator = (key: string, args?: TranslationArgs) => string;

/** 接收怪物目錄的語言 key 或既有快照的名稱，並保留怪物語境。 */
export function monsterNameKey(name: string): string {
  return name.startsWith('monster.') ? name : `monster\u0004${name}`;
}

interface CatalogData {
  translations: TranslationCatalog;
  terms?: TranslationCatalog;
  recovered?: TranslationCatalog;
}

function translateTerms(terms: TranslationCatalog | undefined): (text: string) => string {
  const tokens = Object.keys(terms ?? {})
    .sort((left, right) => right.length - left.length)
    .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!terms || !tokens.length) return (text) => text;

  // 保留原作 Pf() 的詞彙邊界，避免替換複合技能名稱中的局部字詞。
  const pattern = new RegExp(`(?<![\\p{L}'])(${tokens.join('|')})(?![\\p{L}'+]| \\p{Lu})`, 'gu');
  return (text) => text.replace(pattern, (match) => terms[match]);
}

function lookup(catalog: TranslationCatalog | undefined, key: string): string | undefined {
  return catalog && Object.hasOwn(catalog, key) ? catalog[key] : undefined;
}

/** 原作 `IE=/\d+(?:,\d+)?/g`：西班牙文字串中的數字，小數以逗號分隔。 */
const NUMBER_PATTERN = /\d+(?:,\d+)?/g;

/** 原作 `fN`：把數字依序換成 `{0}`、`{1}`……，得到數字範本 key。 */
export function toNumberTemplate(text: string): string {
  let index = 0;
  return text.replace(NUMBER_PATTERN, () => `{${index++}}`);
}

/**
 * 原作 `ga` 的數字範本查詢：直接查不到時，以數字範本 key 再查一次，再把原字串的數字代回。
 * 西班牙文與葡萄牙文保留小數逗號（原作 `jE`），其他語系改用小數點。
 */
function lookupNumberTemplate(
  catalogs: readonly (TranslationCatalog | undefined)[],
  source: string,
  decimalComma: boolean,
): string | undefined {
  const numbers = source.match(NUMBER_PATTERN);
  if (!numbers) return undefined;
  const template = toNumberTemplate(source);
  for (const catalog of catalogs) {
    const translated = lookup(catalog, template);
    if (translated === undefined) continue;
    return translated.replace(/\{(\d+)\}/g, (placeholder, index: string) => {
      const value = numbers[Number(index)];
      if (value === undefined) return placeholder;
      return decimalComma ? value : value.replace(',', '.');
    });
  }
  return undefined;
}

/** 代入有定義的參數並保留尚未提供的佔位符。 */
export function formatTranslation(text: string, args?: TranslationArgs): string {
  return args
    ? text.replace(/\{([\p{L}\p{N}_]+)\}/gu, (placeholder, name: string) =>
        Object.hasOwn(args, name) ? String(args[name]) : placeholder,
      )
    : text;
}

/** 建立即時查詢語系字典、詞彙及插值參數的翻譯函式。 */
export function createTranslator(
  data: CatalogData,
  englishFallback?: TranslationCatalog,
  decimalComma = false,
): Translator {
  const substituteTerms = translateTerms(data.terms);
  return (key, args) => {
    // gettext 語境分隔符保留同一來源文字在不同資料欄位的舊譯。
    const source = key.slice(key.indexOf('\u0004') + 1);
    const monsterName = key.startsWith('monster\u0004') ? lookup(data.terms, source) : undefined;
    const text = monsterName ?? lookup(data.recovered, key) ?? lookup(data.translations, key) ?? lookup(data.translations, source) ??
      lookupNumberTemplate([data.recovered, data.translations], source, decimalComma) ??
      substituteTerms(
        lookup(englishFallback, source) ??
          lookupNumberTemplate([englishFallback], source, decimalComma) ??
          source,
      );
    return formatTranslation(text, args);
  };
}

export const spanishTranslator = createTranslator(
  {
    translations: spanishTranslations,
    terms: spanishTerms,
    recovered: recoveredSpanish,
  },
  undefined,
  true,
);

const loaders = {
  en: async () => {
    const [catalog, { recoveredTranslations }, { recoveredInline }, { standaloneTranslations }, { expansionTranslations }] = await Promise.all([
      import('./data/en'),
      import('./data/recovered-en'),
      import('./data/recovered-inline'),
      import('./data/standalone'),
      import('./data/expansion'),
    ]);
    return {
      ...catalog,
      recovered: recoveredTranslations,
      translations: {
        ...toLocaleInline(recoveredInline, 'en'),
        ...catalog.translations,
        ...toLocaleStandalone(standaloneTranslations, 'en'),
        ...toLocaleStandalone(expansionTranslations, 'en'),
      },
    };
  },
  'zh-TW': async () => {
    const [catalog, { recoveredTranslations }, { recoveredInline }, { standaloneTranslations }, { expansionTranslations }, { monsterNameCatalog }] = await Promise.all([
      import('./data/zh-tw'),
      import('./data/recovered-zh-tw'),
      import('./data/recovered-inline'),
      import('./data/standalone'),
      import('./data/expansion'),
      import('./data/monster-names'),
    ]);
    return {
      ...catalog,
      recovered: recoveredTranslations,
      translations: {
        ...monsterNameCatalog('zh-TW', catalog.terms),
        ...toLocaleInline(recoveredInline, 'zh'),
        ...catalog.translations,
        ...toLocaleStandalone(standaloneTranslations, 'zh-TW'),
        ...toLocaleStandalone(expansionTranslations, 'zh-TW'),
      },
    };
  },
  'pt-BR': async () => {
    const [catalog, { recoveredInline }, { standaloneTranslations }, { expansionTranslations }, { monsterNameCatalog }] = await Promise.all([
      import('./data/pt-br'),
      import('./data/recovered-inline'),
      import('./data/standalone'),
      import('./data/expansion'),
      import('./data/monster-names'),
    ]);
    return {
      ...catalog,
      translations: {
        ...monsterNameCatalog('pt-BR', catalog.terms),
        ...toLocaleInline(recoveredInline, 'pt'),
        ...catalog.translations,
        ...toLocaleStandalone(standaloneTranslations, 'pt-BR'),
        ...toLocaleStandalone(expansionTranslations, 'pt-BR'),
      },
    };
  },
  ja: async () => {
    const [catalog, { recoveredInline }, { standaloneTranslations }, { expansionTranslations }, { monsterNameCatalog }] = await Promise.all([
      import('./data/ja'),
      import('./data/recovered-inline'),
      import('./data/standalone'),
      import('./data/expansion'),
      import('./data/monster-names'),
    ]);
    return {
      ...catalog,
      translations: {
        ...monsterNameCatalog('ja', catalog.terms),
        ...toLocaleInline(recoveredInline, 'ja'),
        ...catalog.translations,
        ...toLocaleStandalone(standaloneTranslations, 'ja'),
        ...toLocaleStandalone(expansionTranslations, 'ja'),
      },
    };
  },
} satisfies Record<Exclude<Locale, 'es'>, () => Promise<CatalogData>>;

function toLocaleInline(
  inline: Readonly<Record<string, { readonly en: string; readonly zh: string; readonly pt: string; readonly ja: string }>>,
  locale: 'en' | 'zh' | 'pt' | 'ja',
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(inline)) {
    out[key] = value[locale];
  }
  return out;
}

function toLocaleStandalone(
  standalone: Readonly<Record<string, { readonly en: string; readonly 'zh-TW': string; readonly 'pt-BR': string; readonly ja: string }>>,
  locale: 'en' | 'zh-TW' | 'pt-BR' | 'ja',
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(standalone)) {
    out[key] = value[locale];
  }
  return out;
}

const pending = new Map<Locale, Promise<Translator>>();

export function loadTranslator(locale: Locale): Promise<Translator> {
  if (locale === 'es') return Promise.resolve(spanishTranslator);

  const cached = pending.get(locale);
  if (cached) return cached;

  const loaded = async () => {
    if (locale === 'en') return createTranslator(await loaders.en());
    const [primary, english] = await Promise.all([loaders[locale](), import('./data/en')]);
    return createTranslator(primary, english.translations, locale === 'pt-BR');
  };
  const request = loaded().catch((error: unknown) => {
    pending.delete(locale);
    throw error;
  });
  pending.set(locale, request);
  return request;
}
