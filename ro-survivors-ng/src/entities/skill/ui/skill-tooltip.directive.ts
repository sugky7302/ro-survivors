import {
  ApplicationRef, createComponent, DestroyRef, Directive, effect, ElementRef,
  EnvironmentInjector, inject, input, type ComponentRef,
} from '@angular/core';
import type { SkillTooltipData } from '../model/skill-tooltip';
import { SkillTooltipComponent } from './skill-tooltip.component';

let nextTooltipId = 0;
const openTooltips = new WeakMap<Document, SkillTooltipDirective>();

/** 把技能提示接到現有圖示。開啟時由 Angular 掛載內容，離開或銷毀時釋放它。 */
@Directive({
  selector: '[roSkillTooltip]',
  host: {
    '(pointerenter)': 'enter()',
    '(pointerleave)': 'leave()',
    '(focus)': 'focus()',
    '(blur)': 'blur()',
    '(click)': 'click()',
  },
})
export class SkillTooltipDirective {
  readonly roSkillTooltip = input.required<string | SkillTooltipData | null>();
  readonly tooltipPlacement = input<'above' | 'below'>('below');
  readonly tooltipOpenOnClick = input(false);

  private readonly trigger = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly app = inject(ApplicationRef);
  private readonly environment = inject(EnvironmentInjector);
  private readonly id = 'ro-skill-tooltip-' + ++nextTooltipId;
  private tooltip: ComponentRef<SkillTooltipComponent> | undefined;
  private listeners?: AbortController;
  private closeTimer?: ReturnType<typeof setTimeout>;
  private hovered = false;
  private focused = false;
  private onTooltip = false;
  private describedBy: string | null = null;

  /** 同步面板上的戰鬥數值，並隨錨點的生命週期清除提示。 */
  constructor() {
    effect(() => {
      const data = this.data();
      if (data) this.tooltip?.setInput('data', data);
      else this.close();
    });
    inject(DestroyRef).onDestroy(() => this.close());
    // 戰鬥結束或結算出現時，由頁面發出事件關閉所有技能提示。
    const win = this.trigger.ownerDocument.defaultView;
    const closeAll = () => this.close();
    win?.addEventListener('ro-close-tooltips', closeAll);
    inject(DestroyRef).onDestroy(() => win?.removeEventListener('ro-close-tooltips', closeAll));
  }

  /** 提示可用時，從滑鼠進入開啟或延續目前提示。 */
  protected enter(): void {
    this.hovered = true;
    this.open();
  }

  /** 延後關閉提示，讓指標可移到提示內容。 */
  protected leave(): void {
    this.hovered = false;
    this.scheduleClose();
  }

  /** 鍵盤取得焦點時保持提示開啟。 */
  protected focus(): void {
    this.focused = true;
    this.open();
  }

  /** 焦點離開時，依指標位置決定是否關閉提示。 */
  protected blur(): void {
    this.focused = false;
    this.scheduleClose();
  }

  /** 在允許點擊開啟的圖示上，支援沒有懸停的裝置。 */
  protected click(): void {
    if (this.tooltipOpenOnClick()) this.focus();
  }

  /** 將技能識別碼轉成提示輸入。空值代表這個圖示沒有技能提示。 */
  private data(): SkillTooltipData | null {
    const value = this.roSkillTooltip();
    return typeof value === 'string' ? { id: value } : value;
  }

  /** 掛載當前文件中的單一提示。開啟後保留既有的無障礙描述關聯。 */
  private open(): void {
    clearTimeout(this.closeTimer);
    const data = this.data();
    if (this.tooltip || !data) return;
    const doc = this.trigger.ownerDocument;
    openTooltips.get(doc)?.close();
    openTooltips.set(doc, this);
    const host = doc.createElement('ro-skill-tooltip');
    host.id = this.id;
    (this.trigger.closest('dialog[open]') ?? doc.body).appendChild(host);
    const ref = createComponent(SkillTooltipComponent, { hostElement: host, environmentInjector: this.environment });
    this.tooltip = ref;
    ref.setInput('anchor', this.trigger);
    ref.setInput('data', data);
    ref.setInput('placement', this.tooltipPlacement());
    this.app.attachView(ref.hostView);
    ref.changeDetectorRef.detectChanges();
    this.describedBy = this.trigger.getAttribute('aria-describedby');
    this.trigger.setAttribute('aria-describedby', [this.describedBy, this.id].filter(Boolean).join(' '));

    const listener = new AbortController();
    this.listeners = listener;
    const { signal } = listener;
    host.addEventListener('pointerenter', () => {
      this.onTooltip = true;
      clearTimeout(this.closeTimer);
    }, { signal });
    host.addEventListener('pointerleave', () => {
      this.onTooltip = false;
      this.scheduleClose();
    }, { signal });
    doc.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.repeat) return;
      if (event.target instanceof Element &&
        event.target.closest('dialog[open]') !== this.trigger.closest('dialog[open]')) return;
      event.preventDefault();
      event.stopPropagation();
      this.close();
    }, { signal, capture: true });
    doc.defaultView?.addEventListener('resize', () => ref.instance.layout(), { signal });
  }

  /** 只有圖示和提示都失去指標，且圖示失去焦點時，才排程關閉。 */
  private scheduleClose(): void {
    clearTimeout(this.closeTimer);
    if (!this.hovered && !this.focused && !this.onTooltip) this.closeTimer = setTimeout(() => this.close(), 150);
  }

  /** 釋放提示的監聽、Angular 檢視和 DOM，並還原錨點的描述關聯。 */
  private close(): void {
    clearTimeout(this.closeTimer);
    if (!this.tooltip) return;
    this.listeners?.abort();
    const host = this.tooltip.location.nativeElement as HTMLElement;
    this.app.detachView(this.tooltip.hostView);
    this.tooltip.destroy();
    host.remove();
    this.tooltip = undefined;
    this.onTooltip = false;
    const doc = this.trigger.ownerDocument;
    if (openTooltips.get(doc) === this) openTooltips.delete(doc);
    if (this.describedBy === null) this.trigger.removeAttribute('aria-describedby');
    else this.trigger.setAttribute('aria-describedby', this.describedBy);
  }
}
