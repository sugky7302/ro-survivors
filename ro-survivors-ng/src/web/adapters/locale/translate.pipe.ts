import { inject, Pipe, type PipeTransform } from '@angular/core';
import type { TranslationArgs } from './catalog';
import { TranslateService } from './translate.service';

/** 依目前語系解析樣板中的翻譯 key 與參數。 */
@Pipe({ name: 'translate', standalone: true, pure: false })
export class TranslatePipe implements PipeTransform {
  private readonly i18n = inject(TranslateService);

  /** 切換語系後重新讀取多層 key。 */
  transform(key: string, args?: TranslationArgs): string {
    return this.i18n.t(key, args);
  }
}
