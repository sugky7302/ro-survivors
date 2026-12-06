import { inject, Pipe, type PipeTransform } from '@angular/core';
import { TranslateService } from './translate.service';

/** 物品／卡片／寵物蛋／藥水素材名稱 pipe（原作 Op，與一般 translate 分開）。 */
@Pipe({ name: 'itemName', standalone: true, pure: false })
export class ItemNamePipe implements PipeTransform {
  private readonly i18n = inject(TranslateService);

  transform(englishName: string): string {
    return this.i18n.itemName(englishName);
  }
}
