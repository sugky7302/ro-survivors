import { terms as spanishTerms, translations as spanishTranslations } from './data/es';
import type { Locale } from './locale';

export type TranslationArgs = Readonly<Record<string, string | number>>;
export type TranslationCatalog = Readonly<Record<string, string>>;
export type Translator = (key: string, args?: TranslationArgs) => string;

interface CatalogData {
  translations: TranslationCatalog;
  terms?: TranslationCatalog;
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

export function createTranslator(data: CatalogData, englishFallback?: TranslationCatalog): Translator {
  const substituteTerms = translateTerms(data.terms);
  return (key, args) => {
    const text = lookup(data.translations, key) ?? substituteTerms(lookup(englishFallback, key) ?? key);
    return args
      ? text.replace(/\{(\w+)\}/g, (placeholder, name: string) =>
          Object.hasOwn(args, name) ? String(args[name]) : placeholder,
        )
      : text;
  };
}

export const spanishTranslator = createTranslator({
  translations: spanishTranslations,
  terms: spanishTerms,
});

const loaders = {
  en: () => import('./data/en'),
  'zh-TW': () => import('./data/zh-tw'),
  'pt-BR': () => import('./data/pt-br'),
  ja: () => import('./data/ja'),
} satisfies Record<Exclude<Locale, 'es'>, () => Promise<CatalogData>>;

const pending = new Map<Locale, Promise<Translator>>();

export function loadTranslator(locale: Locale): Promise<Translator> {
  if (locale === 'es') return Promise.resolve(spanishTranslator);

  const cached = pending.get(locale);
  if (cached) return cached;

  const loaded = async () => {
    if (locale === 'en') return createTranslator(await loaders.en());
    const [primary, english] = await Promise.all([loaders[locale](), loaders.en()]);
    return createTranslator(primary, english.translations);
  };
  const request = loaded().catch((error: unknown) => {
    pending.delete(locale);
    throw error;
  });
  pending.set(locale, request);
  return request;
}
