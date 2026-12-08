import { Directive, ElementRef, inject, input, output, type OnDestroy } from '@angular/core';
import { OverlayService } from './overlay-state';
import type { TooltipRequest } from './overlay.types';

/** 在游標或鍵盤聚焦時顯示品質名稱，沿用全域提示的位置與生命週期。 */
@Directive({
  selector: '[roQualityTooltip]',
  host: {
    '(pointerenter)': 'show()',
    '(pointerleave)': 'leave()',
    '(focus)': 'focus($event)',
    '(blur)': 'hide()',
    '(keydown.escape)': 'hide()',
  },
})
export class RoQualityTooltipDirective implements OnDestroy {
  readonly roQualityTooltip = input<{ readonly title: string; readonly quality: number } | null>(null);
  /** 有詳細提示時，由使用圖示的元件負責呈現。 */
  readonly qualityTooltipCustom = input(false);
  /** 讓詳細提示在圖示取得鍵盤焦點時開啟。 */
  readonly qualityTooltipFocus = output<FocusEvent>();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly overlay = inject(OverlayService);
  private active?: TooltipRequest;

  /** 依圖示的提示模式顯示品質名稱或轉送焦點事件。 */
  protected focus(event: FocusEvent): void {
    if (this.qualityTooltipCustom()) this.qualityTooltipFocus.emit(event);
    else this.show();
  }

  /** 以觸發元素的目前位置顯示提示。 */
  protected show(): void {
    const tooltip = this.roQualityTooltip();
    if (this.qualityTooltipCustom() || !tooltip?.title) return;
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
