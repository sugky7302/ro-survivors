import { inject, Pipe } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { TranslatePipe, TranslateService } from '@shared/lib/i18n';
import type { Locale, TranslationArgs } from '@shared/lib/i18n';

const titles = {
  'Aviso legal, normas y privacidad': ['Legal notice, rules and privacy', '法律聲明、規則與隱私'],
  Créditos: ['Credits', '製作名單'],
  'Volver a la portada': ['Back to the title screen', '返回標題畫面'],
} as const;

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

@Pipe({ name: 'translate', pure: false })
export class PublicationTranslatePipe extends TranslatePipe {
  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap);
  private readonly service = inject(TranslateService);

  override transform(key: string, args?: TranslationArgs): string {
    if (!Object.hasOwn(titles, key)) return super.transform(key, args);
    const locale = resolvePublicationLocale(
      this.query()?.get('lang') ?? null,
      this.service.locale(),
    );
    if (locale === 'es') return key;
    return titles[key as keyof typeof titles][locale === 'en' ? 0 : 1];
  }
}
