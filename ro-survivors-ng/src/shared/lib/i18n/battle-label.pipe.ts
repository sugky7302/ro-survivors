import { inject, Pipe, type PipeTransform } from '@angular/core';
import { translateBattleLabel } from './battle-label';
import type { TranslationArgs } from './catalog';
import { TranslateService } from './translate.service';

/** 顯示戰鬥語系 key，以及從既有資料或續玩快照讀到的名稱。 */
@Pipe({ name: 'battleLabel', standalone: true, pure: false })
export class BattleLabelPipe implements PipeTransform {
  private readonly i18n = inject(TranslateService);

  /** 先解析資料名稱的語系 key，並隨目前語系更新。 */
  transform(value: string, args?: TranslationArgs): string {
    return translateBattleLabel(value, (key, params) => this.i18n.t(key, params), this.i18n.locale(), args);
  }
}
