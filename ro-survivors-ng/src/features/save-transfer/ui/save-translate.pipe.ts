import { inject, Pipe } from '@angular/core';
import { TranslatePipe, TranslateService } from '@shared/lib/i18n';
import type { TranslationArgs } from '@shared/lib/i18n';
import { SAVE_TEXT } from '../model/data/save-text.data';

@Pipe({ name: 'translate', pure: false })
export class SaveTranslatePipe extends TranslatePipe {
  private readonly service = inject(TranslateService);

  override transform(key: string, args?: TranslationArgs): string {
    const locale = this.service.locale();
    const original =
      Object.hasOwn(SAVE_TEXT, key) && locale !== 'es' ? SAVE_TEXT[key][locale] : undefined;
    return original ?? super.transform(key, args);
  }
}
