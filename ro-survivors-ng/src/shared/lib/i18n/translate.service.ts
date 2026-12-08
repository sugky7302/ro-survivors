import { computed, DOCUMENT, inject, Injectable, isDevMode, signal } from '@angular/core';
import { LOCAL_STORAGE_PORT, patchJsonRecord, readJsonRecord } from '@shared/lib/storage';
import { loadTranslator, spanishTranslator, type TranslationArgs, type Translator } from './catalog';
import { lookupItemName } from './item-names';
import { createKeyTranslator, type LocaleCatalog } from './key-catalog';
import { DEFAULT_LOCALE, resolveLocale, supportedLocales, type Locale } from './locale';
import { loadLocaleDomain, type TranslationDomain } from './locale-catalog-loader';

const settingsKey = 'ro-survivors:settings';

/** 載入翻譯目錄並通知本次工作階段的語系變更。 */
@Injectable({ providedIn: 'root' })
export class TranslateService {
  private readonly document = inject(DOCUMENT);
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly current = signal<{ locale: Locale; translate: Translator }>({
    locale: DEFAULT_LOCALE,
    translate: spanishTranslator,
  });

  readonly locale = computed(() => this.current().locale);
  readonly supportedLocales = supportedLocales;
  private latestRequest = 0;
  private appliedLocale?: Locale;
  private initialization?: Promise<void>;

  private readonly domains = new Set<TranslationDomain>(['global']);
  private readonly catalogs = signal<Partial<Record<Locale, LocaleCatalog>>>({});
  private readonly domainRequests = new Map<string, Promise<void>>();
  private readonly translator = computed(() => {
    const { locale, translate } = this.current();
    return createKeyTranslator(this.catalogs()[locale] ?? {}, this.catalogs()[DEFAULT_LOCALE] ?? {}, translate,
      isDevMode() ? (key) => console.warn(`缺少翻譯 ${key}（${locale}／${DEFAULT_LOCALE}）。`) : undefined);
  });

  /** 在應用程式開始繪製之前完成語系載入。 */
  initialize(): Promise<void> {
    return (this.initialization ??= this.selectLocale(this.preferredLocale(), false));
  }

  /** 載入並套用玩家選擇的語系。 */
  async setLocale(value: string): Promise<void> {
    const locale = resolveLocale(value);
    if (locale) await this.selectLocale(locale, true);
  }

  /** 在路由顯示前載入所需領域。語系切換重用已進入的領域。 */
  async preloadDomains(domains: readonly TranslationDomain[]): Promise<void> {
    for (const domain of domains) this.domains.add(domain);
    await this.initialize();
    let locale: Locale;
    do {
      locale = this.locale();
      await this.loadDomains(locale, domains);
    } while (locale !== this.locale());
  }

  /** 查找多層 key，並依需要帶入參數。 */
  t(key: string, args?: TranslationArgs): string {
    return this.translator()(key, args);
  }

  /** 保留已在使用的翻譯介面。 */
  translate(key: string, args?: TranslationArgs): string {
    return this.t(key, args);
  }

  /** 物品／卡片／寵物蛋／藥水素材名稱查表（原作 Op，只吃英文原名）。 */
  itemName(englishName: string): string {
    return lookupItemName(englishName, this.locale());
  }

  /** 讀取現有設定，未設定時以繁體中文啟動。 */
  private preferredLocale(): Locale {
    try {
      return resolveLocale(readJsonRecord(this.storage, settingsKey)?.['lang']) ?? DEFAULT_LOCALE;
    } catch {
      return DEFAULT_LOCALE;
    }
  }

  /** 共用載入中的領域及已取得的目錄，失敗時讓下一次進入重試。 */
  private loadDomain(locale: Locale, domain: TranslationDomain): Promise<void> {
    const key = `${locale}/${domain}`;
    const existing = this.domainRequests.get(key);
    if (existing) return existing;
    const pending = loadLocaleDomain(locale, domain).then((contents) => {
      this.catalogs.update((catalogs) => ({
        ...catalogs,
        [locale]: { ...catalogs[locale], [domain]: contents },
      }));
    }).catch(() => {
      this.domainRequests.delete(key);
    });
    this.domainRequests.set(key, pending);
    return pending;
  }

  /** 讓目前語系與繁中對相同領域並行載入。 */
  private async loadDomains(locale: Locale, domains: Iterable<TranslationDomain>): Promise<void> {
    const locales = locale === DEFAULT_LOCALE ? [locale] : [locale, DEFAULT_LOCALE];
    await Promise.all([...domains].flatMap((domain) => locales.map((lang) => this.loadDomain(lang, domain))));
  }

  /** 同時載入選定語系與繁中後備，只套用最新一筆選擇。 */
  private async selectLocale(locale: Locale, persist: boolean): Promise<void> {
    const request = ++this.latestRequest;
    let domainCount = this.domains.size;
    const ready = this.loadDomains(locale, this.domains);
    let legacy: Translator;
    try {
      legacy = await loadTranslator(locale);
    } catch (error) {
      if (request !== this.latestRequest) return;
      if (persist) throw error;
      locale = DEFAULT_LOCALE;
      legacy = await loadTranslator(DEFAULT_LOCALE).catch(() => spanishTranslator);
    }
    await ready;
    while (request === this.latestRequest && domainCount !== this.domains.size) {
      domainCount = this.domains.size;
      await this.loadDomains(locale, this.domains);
    }
    if (request !== this.latestRequest) return;

    if (persist) {
      try {
        patchJsonRecord(this.storage, settingsKey, { lang: locale });
      } catch {
        // 瀏覽器禁止寫入時，仍可切換本次工作階段的語系。
      }
    }
    this.applyLocale(locale, legacy);
  }

  /** 先更新可觀察的翻譯，再通知依賴文件語言的訂閱者。 */
  private applyLocale(locale: Locale, translate: Translator): void {
    this.current.set({ locale, translate });
    if (this.appliedLocale === locale) return;
    this.appliedLocale = locale;
    this.document.documentElement.lang = locale;

    const view = this.document.defaultView;
    if (view) view.dispatchEvent(new view.Event('ro-lang'));
  }
}
