import { computed, DOCUMENT, inject, Injectable, signal } from '@angular/core';
import { LOCAL_STORAGE_PORT, patchJsonRecord, readJsonRecord } from '@shared/lib/storage';
import { loadTranslator, spanishTranslator, type TranslationArgs, type Translator } from './catalog';
import { lookupItemName } from './item-names';
import { detectLocale, isLocale, supportedLocales, type Locale } from './locale';

const settingsKey = 'ro-survivors:settings';

@Injectable({ providedIn: 'root' })
export class TranslateService {
  private readonly document = inject(DOCUMENT);
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly current = signal<{ locale: Locale; translate: Translator }>({
    locale: 'es',
    translate: spanishTranslator,
  });

  readonly locale = computed(() => this.current().locale);
  readonly supportedLocales = supportedLocales;
  private latestRequest = 0;
  private appliedLocale?: Locale;
  private initialization?: Promise<void>;

  constructor() {
    void this.initialize();
  }

  initialize(): Promise<void> {
    return (this.initialization ??= this.selectLocale(this.preferredLocale(), false));
  }

  async setLocale(locale: Locale): Promise<void> {
    if (isLocale(locale)) await this.selectLocale(locale, true);
  }

  translate(key: string, args?: TranslationArgs): string {
    return this.current().translate(key, args);
  }

  /** 物品／卡片／寵物蛋／藥水素材名稱查表（原作 Op，只吃英文原名）。 */
  itemName(englishName: string): string {
    return lookupItemName(englishName, this.locale());
  }

  private preferredLocale(): Locale {
    try {
      const saved = readJsonRecord(this.storage, settingsKey)?.['lang'];
      if (isLocale(saved)) return saved;
    } catch {
      // 瀏覽器禁止讀取時，使用目前的瀏覽器語言。
    }
    return detectLocale(this.document.defaultView?.navigator.language);
  }

  private async selectLocale(locale: Locale, persist: boolean): Promise<void> {
    const request = ++this.latestRequest;
    let translator: Translator;
    try {
      translator = await loadTranslator(locale);
    } catch (error) {
      if (request !== this.latestRequest) return;
      if (persist) throw error;
      this.applyLocale('es', spanishTranslator);
      return;
    }
    if (request !== this.latestRequest) return;

    if (persist) {
      try {
        patchJsonRecord(this.storage, settingsKey, { lang: locale });
      } catch {
        // 瀏覽器禁止寫入時，仍可切換本次工作階段的語系。
      }
    }
    this.applyLocale(locale, translator);
  }

  private applyLocale(locale: Locale, translate: Translator): void {
    if (this.appliedLocale === locale) return;
    this.appliedLocale = locale;
    this.current.set({ locale, translate });
    this.document.documentElement.lang = locale;

    const view = this.document.defaultView;
    if (view) view.dispatchEvent(new view.Event('ro-lang'));
  }
}
