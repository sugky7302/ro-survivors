import { Directive, ElementRef, effect, inject, input, output, type OnDestroy } from '@angular/core';
import { OverlayService } from './overlay-state';
import type { QualityTooltipContent, TooltipRequest } from './overlay.types';

let tooltipSequence = 0;

/** 透過同一個覆蓋層顯示品質名稱和道具說明。 */
@Directive({
  selector: '[roQualityTooltip]',
  host: {
    '(pointerenter)': 'enter($event)',
    '(pointerleave)': 'leave()',
    '(pointerdown)': 'press($event)',
    '(pointercancel)': 'cancelTouch()',
    '(focus)': 'focus($event)',
    '(blur)': 'blur()',
  },
})
export class RoQualityTooltipDirective implements OnDestroy {
  readonly roQualityTooltip = input<QualityTooltipContent | null>(null);
  /** 由呼叫端呈現已有的詳細提示。 */
  readonly qualityTooltipCustom = input(false);
  /** 選卡時，第一下觸控先顯示說明，第二下可選取。 */
  readonly qualityTooltipTouchSelect = input(false);
  readonly qualityTooltipFocus = output<FocusEvent>();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly overlay = inject(OverlayService);
  private readonly id = 'ro-quality-tooltip-' + (++tooltipSequence);
  private readonly lifetime = new AbortController();
  private listeners?: AbortController;
  private active?: TooltipRequest;
  private content?: QualityTooltipContent;
  private pinned = false;
  private suppressTouchClick = false;
  private describedBy?: string | null;

  /** 同步開啟中的提示，並先處理選卡的第一下觸控。 */
  constructor() {
    effect(() => {
      const content = this.roQualityTooltip();
      const visible = this.overlay.tooltip();
      if (!this.active) return;
      if (visible !== this.active || !content) this.hide();
      else if (content !== this.content) this.show();
    });
    this.host.addEventListener('click', (event) => {
      if (!this.suppressTouchClick || event.detail === 0) return;
      this.suppressTouchClick = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, { capture: true, signal: this.lifetime.signal });
    // 戰鬥結束或結算出現時，由頁面發出事件關閉所有品質提示。
    const win = this.host.ownerDocument.defaultView;
    const hideAll = () => this.hide();
    win?.addEventListener('ro-close-tooltips', hideAll);
    this.lifetime.signal.addEventListener('abort', () => win?.removeEventListener('ro-close-tooltips', hideAll));
  }

  /** 滑鼠或觸控筆移入時顯示說明。 */
  protected enter(event: PointerEvent): void {
    if (event.pointerType !== 'touch') this.show();
  }

  /** 依圖示的提示模式顯示品質名稱或轉送焦點事件。 */
  protected focus(event: FocusEvent): void {
    if (this.qualityTooltipCustom()) this.qualityTooltipFocus.emit(event);
    else this.show();
  }

  /** 讓觸控固定提示，第二次點擊可關閉。 */
  protected press(event: PointerEvent): void {
    if (event.pointerType !== 'touch' || !this.roQualityTooltip()?.body || this.qualityTooltipCustom()) return;
    const alreadyPinned = this.pinned && this.active === this.overlay.tooltip();
    if (alreadyPinned) {
      this.hide();
      return;
    }
    this.pinned = true;
    this.suppressTouchClick = this.qualityTooltipTouchSelect();
    this.show();
  }

  /** 觸控取消時清除尚未使用的選卡事件。 */
  protected cancelTouch(): void {
    this.suppressTouchClick = false;
    if (this.pinned) this.hide();
  }

  /** 用觸發元素的位置開啟提示。詳細內容會在渲染後量測。 */
  private show(): void {
    const content = this.roQualityTooltip();
    if (this.qualityTooltipCustom() || !content?.title) return;
    const detailed = Boolean(content.body);
    if (this.listeners && detailed !== Boolean(this.content?.body)) this.stopListening();
    const { left, bottom } = this.host.getBoundingClientRect();
    this.content = content;
    this.active = {
      ...content,
      ...(content.body ? { anchor: this.host, id: this.id } : {}),
      x: left, y: bottom + 6,
    };
    if (!this.listeners) this.listenForDismissal(detailed);
    this.overlay.showTooltip(this.active);
  }

  /** 讓顯示中的提示先接收 Esc。詳細提示也具有描述關聯與外部點擊關閉。 */
  private listenForDismissal(detailed: boolean): void {
    this.listeners = new AbortController();
    const { signal } = this.listeners;
    const document = this.host.ownerDocument;
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.repeat ||
        this.overlay.activeDialog() || this.active !== this.overlay.tooltip()) return;
      if (event.target instanceof Element &&
        event.target.closest('dialog[open]') !== this.host.closest('dialog[open]')) return;
      event.preventDefault();
      event.stopPropagation();
      this.hide();
    }, { capture: true, signal });
    if (!detailed) return;

    this.describedBy = this.host.getAttribute('aria-describedby');
    this.host.setAttribute('aria-describedby', [this.describedBy, this.id].filter(Boolean).join(' '));
    document.addEventListener('pointerdown', (event) => {
      if (!event.composedPath().includes(this.host)) this.hide();
    }, { capture: true, signal });
    const refresh = () => this.show();
    const viewport = document.defaultView?.visualViewport;
    document.defaultView?.addEventListener('resize', refresh, { signal });
    viewport?.addEventListener('resize', refresh, { signal });
    viewport?.addEventListener('scroll', refresh, { signal });
  }

  /** 滑鼠移出後關閉詳細提示。觸控固定的提示等候後續操作。 */
  protected leave(): void {
    if (!this.pinned && (this.content?.body || !this.host.matches(':focus'))) this.hide();
  }

  /** 失去鍵盤焦點後關閉提示。 */
  protected blur(): void {
    if (!this.pinned) this.hide();
  }

  /** 關閉這個元素開啟的提示並復原描述關連。 */
  protected hide(): void {
    if (this.active && this.active === this.overlay.tooltip()) this.overlay.hideTooltip();
    this.stopListening();
    this.active = undefined;
    this.content = undefined;
    this.suppressTouchClick = false;
    this.pinned = false;
  }

  /** 釋放這次開啟的監聽，並還原由詳細提示設定的描述關聯。 */
  private stopListening(): void {
    this.listeners?.abort();
    this.listeners = undefined;
    if (this.describedBy === null) this.host.removeAttribute('aria-describedby');
    else if (this.describedBy !== undefined) this.host.setAttribute('aria-describedby', this.describedBy);
    this.describedBy = undefined;
  }

  /** 元素銷毀時清除其提示和事件。 */
  ngOnDestroy(): void {
    this.hide();
    this.lifetime.abort();
  }
}
