export type { TranslationArgs, Translator } from './catalog';
export { detectLocale, isLocale, localeKeySegment, localeOptions, supportedLocales } from './locale';
export type { Locale } from './locale';
export { formatLocale, formatSignedStatValue, formatStatValue, roundStatComparison } from './locale-format';
export { TranslatePipe } from './translate.pipe';
export { TranslateService } from './translate.service';
export { loadLocaleDomain, type TranslationDomain } from './locale-catalog-loader';
export type { LocaleCatalog } from './key-catalog';
export { formatTranslation } from './catalog';
