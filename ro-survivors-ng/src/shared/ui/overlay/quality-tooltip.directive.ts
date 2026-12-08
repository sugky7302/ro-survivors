import { Directive, ElementRef, inject, input, type OnDestroy } from '@angular/core';
import { OverlayService } from './overlay-state';
import type { TooltipRequest } from './overlay.types';

/** 在游標或鍵盤聚焦時顯示品質名稱，沿用全域提示的位置與生命週期。 */
@Directive({
  selector: '[roQualityTooltip]',
  host: {
    '(pointerenter)': 'show()',
    '(pointerleave)': 'leave()',
    '(focus)': 'show()',
    '(blur)': 'hide()',
    '(keydown.escape)': 'hide()',
  },
})
export class RoQualityTooltipDirective implements OnDestroy {
  readonly roQualityTooltip = input<{ readonly title: string; readonly quality: number } | null>(null);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly overlay = inject(OverlayService);
  private active?: TooltipRequest;

  /** 以觸發元素的目前位置顯示提示。 */
  protected show(): void {
    const tooltip = this.roQualityTooltip();
    if (!tooltip?.title) return;
    const { left, bottom } = this.host.nativeElement.getBoundingClientRect();
    this.active = { ...tooltip, x: left, y: bottom + 6 };
    this.overlay.showTooltip(this.active);
  }

  /** 若游標離開但鍵盤焦點仍在觸發元素上，保留提示。 */
  protected leave(): void {
    if (!this.host.nativeElement.matches(':focus')) this.hide();
  }

  /** 只關閉這個元素開啟且仍在顯示的提示。 */
  protected hide(): void {
    if (this.active && this.active === this.overlay.tooltip()) this.overlay.hideTooltip();
    this.active = undefined;
  }

  /** 元素銷毀時回收其提示。 */
  ngOnDestroy(): void {
    this.hide();
  }
}
