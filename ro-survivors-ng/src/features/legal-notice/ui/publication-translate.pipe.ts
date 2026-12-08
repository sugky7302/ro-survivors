import { inject, Pipe } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { localeKeySegment, TranslatePipe, TranslateService } from '@shared/lib/i18n';
import type { Locale, TranslationArgs } from '@shared/lib/i18n';

const publicationTitles = new Map([
  ['title.legal.notice', 'legal'],
  ['global.credits', 'credits'],
  ['global.backToTitle', 'back'],
]);

/** 決定法律頁使用的出版語系。 */
export function resolvePublicationLocale(
  requested: string | null,
  current: Locale,
): 'es' | 'en' | 'zh-TW' {
  const code = requested?.toLowerCase();
  if (code === 'es' || code === 'es-es') return 'es';
  if (code === 'zh-tw' || code === 'zh-hant' || code === 'zh') return 'zh-TW';
  if (code === 'en' || code === 'pt-br' || code === 'ja') return 'en';
  return current === 'es' || current === 'zh-TW' ? current : 'en';
}

/** 依網址選擇法律頁與製作名單的出版語系鍵。 */
@Pipe({ name: 'translate', pure: false })
export class PublicationTranslatePipe extends TranslatePipe {
  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap);
  private readonly service = inject(TranslateService);

  /** 讓導覽文字與出版內容共用同一語系選擇。 */
  override transform(key: string, args?: TranslationArgs): string {
    const title = publicationTitles.get(key);
    if (!title) return super.transform(key, args);
    const locale = resolvePublicationLocale(
      this.query()?.get('lang') ?? null,
      this.service.locale(),
    );
    return super.transform(`title.publication.${title}.${localeKeySegment(locale)}`, args);
  }
}
