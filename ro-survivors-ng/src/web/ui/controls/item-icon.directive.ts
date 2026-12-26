import { Directive, input, linkedSignal, output } from '@angular/core';
import { resolveHdItemIcon } from '@web/adapters/assets';

/** 按需載入高清物品圖示。高清圖失敗時重試原圖，兩者皆失敗才通知宿主。 */
@Directive({
  selector: 'img[roItemIcon]',
  host: {
    '[src]': 'hdUrl() ?? roItemIcon()',
    '[style.image-rendering]': 'hdUrl() ? "auto" : null',
    '(error)': 'onError()',
  },
})
export class RoItemIconDirective {
  readonly roItemIcon = input.required<string | null | undefined>();
  readonly originalFailed = output<void>();
  protected readonly hdUrl = linkedSignal(() => resolveHdItemIcon(this.roItemIcon() ?? ''));

  /** 只重試一次。更換物品時由來源訊號重設高清網址。 */
  protected onError(): void {
    if (this.hdUrl()) this.hdUrl.set(null);
    else this.originalFailed.emit();
  }
}
