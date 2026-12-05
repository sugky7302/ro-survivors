import { inject, Pipe, type PipeTransform } from '@angular/core';
import type { TranslationArgs } from './catalog';
import { TranslateService } from './translate.service';

@Pipe({ name: 'translate', standalone: true, pure: false })
export class TranslatePipe implements PipeTransform {
  private readonly i18n = inject(TranslateService);

  transform(key: string, args?: TranslationArgs): string {
    return this.i18n.translate(key, args);
  }
}
