import {
  afterRenderEffect, ChangeDetectionStrategy, Component, computed, DestroyRef, DOCUMENT, ElementRef, inject,
  input, signal, viewChild,
} from '@angular/core';
import { TranslatePipe } from '@web/adapters/locale';
import {
  RoGearIconComponent, layoutRoTooltip, RoQualityTooltipDirective, RoTooltipContentComponent,
  type QualityTooltipContent,
} from '@web/ui/controls';

/** 戰利品圖示及已依目前語系整理的道具明細。 */
export interface SummaryLootItemView {
  readonly icon?: string;
  readonly title: string;
  /** 採用掉落物的品質索引，普通從 0 起算。 */
  readonly quality: number;
  readonly subtitle?: string;
  readonly details?: readonly string[];
  readonly gearTooltip?: QualityTooltipContent;
}

/** 暫停畫面使用的已取得裝備與卡片清單。 */
export interface SummaryLootView {
  readonly items: readonly SummaryLootItemView[];
  readonly cards: readonly SummaryLootItemView[];
}

/** 繫結目前提示與圖示，供鍵盤、滑鼠及觸控共同使用。 */
interface LootTooltip {
  readonly anchor: HTMLElement;
  readonly item: SummaryLootItemView;
  readonly pinned: boolean;
}

let nextTooltipId = 0;

/** 暫停與結算共用的戰利品圖示和詳細提示。 */
@Component({
  selector: 'ro-summary-loot',
  imports: [RoGearIconComponent, TranslatePipe, RoQualityTooltipDirective, RoTooltipContentComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-mode]': 'mode()' },
  template: `
    <div class="go-loot" data-testid="summary-loot">
      @for (group of groups(); track group.label) {
        <section class="go-box">
          <h3 class="go-box-title">{{ group.label | translate }}</h3>
          <div [class]="group.card ? 'go-cards' : 'go-items'">
            @for (item of group.items; track $index) {
              <button #trigger type="button" class="loot-trigger" [attr.aria-label]="item.title"
                [attr.aria-expanded]="active()?.anchor === trigger"
                [attr.aria-controls]="active()?.anchor === trigger ? tooltipId : null"
                (pointermove)="hover($event, item)" (pointerleave)="leave()"
                [roQualityTooltip]="item" [qualityTooltipCustom]="true"
                (qualityTooltipFocus)="show($event, item)" (blur)="scheduleClose()" (click)="show($event, item, true)">
                @let gearItemId = item.gearTooltip?.body?.gearItemId;
                @if (gearItemId != null) {
                  <ro-gear-icon class="loot-gear-icon" [itemId]="gearItemId" [quality]="item.gearTooltip?.quality" />
                } @else {
                  @if (item.icon) { <img [attr.data-quality]="item.quality" [src]="item.icon" alt="" /> }
                }
              </button>
            }
          </div>
        </section>
      }
    </div>
    @if (active(); as tip) {
      <div #panel [id]="tooltipId" class="loot-tip" [class.tooltip]="tip.item.gearTooltip" [class.quality-tooltip]="tip.item.gearTooltip" popover="manual" role="tooltip" [attr.data-quality]="tip.item.quality"
        (pointerenter)="enterTip()" (pointerleave)="leave()">
        @if (tip.item.gearTooltip; as gearTooltip) {
          <ro-tooltip-content [content]="gearTooltip" />
        } @else {
          <header class="loot-tip-heading" [class.quality-on-dark]="mode() === 'row'">
            @if (tip.item.icon) { <img [src]="tip.item.icon" alt="" /> }
            <div>
              <strong class="quality-dark-name">{{ tip.item.title }}</strong>
              @if (tip.item.subtitle) { <small>{{ tip.item.subtitle }}</small> }
            </div>
          </header>
          @if (tip.item.details?.length) {
            <ul>
              @for (detail of tip.item.details; track $index) { <li>{{ detail }}</li> }
            </ul>
          }
        }
      </div>
    }
  `,
  styles: `
    .loot-gear-icon { --gear-icon-size: 30px; }
    :host { display: block; }
    .go-loot { display: grid; grid-template-columns: repeat(auto-fit, minmax(0, 1fr)); gap: 8px; }
    .go-box { min-width: 0; padding: 8px 10px 4px; border-radius: 12px; background: var(--ro-surface);
      border: 1px solid var(--ro-line, light-dark(#c5d3ee, var(--ro-border))); box-shadow: 0 1px 2px #24304f14; }
    .go-box-title { margin: 0 0 6px; font-weight: 900; font-size: var(--fs-sm);
      letter-spacing: .6px; text-transform: uppercase; text-align: start; color: var(--ro-blue-2, #3a5bb4); }
    .go-items, .go-cards { overflow-x: auto; overflow-y: hidden; padding: 2px 2px 4px; }
    .go-items { display: grid; grid-auto-flow: column; grid-template-rows: repeat(2, 30px);
      grid-auto-columns: 30px; gap: 4px; }
    .go-cards { display: flex; gap: 5px; }
    .loot-trigger { flex: none; display: block; padding: 0; border: 0; border-radius: 6px;
      background: transparent; cursor: pointer; }
    .loot-trigger:is(:focus-visible, [aria-expanded="true"]) { outline: 2px solid var(--ro-blue-2); }
    .loot-trigger img { display: block; box-sizing: border-box; }
    .go-items img { width: 30px; height: 30px; image-rendering: pixelated; padding: 2px;
      border: 1px solid var(--ro-blue-1, #5b7fd4); border-radius: 7px; background: linear-gradient(light-dark(#f3f7ff, var(--ro-surface)), light-dark(#d3e0f8, var(--ro-panel-2))); }
    .go-cards img { height: 64px; width: auto; aspect-ratio: 3 / 4; border-radius: 6px; border: 1px solid; }
    .loot-trigger img[data-quality] { border-color: var(--quality-border);
      box-shadow: inset 0 0 8px var(--quality-glow); background: var(--quality-bg); }
    .loot-tip { inset: auto; margin: 0; box-sizing: border-box; overflow: auto;
      overscroll-behavior: contain; pointer-events: auto; text-align: start; }
    .loot-tip.tooltip { inline-size: max-content; }
    .loot-tip:not(.tooltip) { position: fixed; z-index: 100; inset: auto; margin: 0; width: 290px; padding: 0;
      overflow: auto; overscroll-behavior: contain; box-sizing: border-box;
      color: var(--item-card-text); background: var(--item-card-surface); border: 1px solid var(--ro-border);
      border-radius: 10px; box-shadow: 0 6px 22px #12265644; text-align: start; font: inherit; font-size: var(--fs-md); }
    .loot-tip-heading { display: flex; align-items: center; gap: 8px; padding: 8px 10px;
      color: #fff; background: var(--ro-title); text-shadow: 1px 1px #1d2d57; }
    .loot-tip-heading img { width: 32px; height: 42px; object-fit: contain; image-rendering: pixelated; }
    .loot-tip-heading small { display: block; }
    .loot-tip ul { margin: 0; padding: 7px 10px; list-style: none; display: grid; gap: 3px; }
    @media (max-width: 720px) { .go-loot { grid-template-columns: minmax(0, 1fr); } }
    /* 格子模式：格子尺寸固定，欄數由容器寬度決定，只允許垂直捲動。 */
    :host([data-mode='grid']) { display: flex; flex-direction: column; min-height: 0; }
    :host([data-mode='grid']) .loot-tip-heading .quality-dark-name {
      text-shadow: 0 1px 2px #101c39, 0 0 3px #101c39, 0 0 10px var(--quality-glow);
    }
    :host([data-mode='grid']) .loot-gear-icon { --gear-icon-size: 44px; }
    :host([data-mode='grid']) .go-loot { display: flex; flex-direction: column; flex: 1; min-height: 0; gap: 8px; }
    :host([data-mode='grid']) .go-box { display: flex; flex-direction: column; min-height: 0; padding-bottom: 8px; }
    :host([data-mode='grid']) .go-box:first-child { flex: 3 1 0; }
    :host([data-mode='grid']) .go-box:not(:first-child) { flex: 2 1 0; }
    :host([data-mode='grid']) .go-items, :host([data-mode='grid']) .go-cards { flex: 1; min-height: 0; overflow-x: hidden; overflow-y: auto;
      display: grid; grid-auto-flow: row; grid-template-rows: none; grid-auto-rows: max-content;
      justify-content: start; align-content: start; gap: 6px; }
    :host([data-mode='grid']) .go-items { grid-template-columns: repeat(auto-fill, 44px); }
    :host([data-mode='grid']) .go-cards { grid-template-columns: repeat(auto-fill, 96px); }
    :host([data-mode='grid']) .go-items img { width: 44px; height: 44px; }
    :host([data-mode='grid']) .go-cards img { width: 96px; height: 128px; }
  `,
})
export class SummaryLootComponent {
  /** row：單列橫向捲動（暫停畫面）。grid：固定格子換行、只垂直捲動（結算畫面）。 */
  readonly mode = input<'row' | 'grid'>('row');
  readonly items = input.required<readonly SummaryLootItemView[]>();
  readonly cards = input.required<readonly SummaryLootItemView[]>();

  /** 僅顯示含有戰利品的群組。 */
  protected readonly groups = computed(() => [
    { label: 'battle.loot.obtained', items: this.items(), card: false },
    { label: 'battle.loot.cardsObtained', items: this.cards(), card: true },
  ].filter((group) => group.items.length > 0));
  protected readonly active = signal<LootTooltip | null>(null);
  protected readonly tooltipId = 'summary-loot-tip-' + ++nextTooltipId;

  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly document = inject(DOCUMENT);
  private hovered = false;
  private closeTimer?: ReturnType<typeof setTimeout>;

  /** 隨面板掛載監聽關閉與定位，並在卸載時清除。 */
  constructor() {
    const listener = new AbortController();
    const { signal } = listener;
    inject(DestroyRef).onDestroy(() => {
      listener.abort();
      clearTimeout(this.closeTimer);
    });
    afterRenderEffect(() => this.layout());
    this.document.addEventListener('keydown', this.onEscape, { capture: true, signal });
    this.document.addEventListener('pointerdown', this.onOutside, { capture: true, signal });
    this.document.addEventListener('scroll', this.layout, { capture: true, signal });
    const view = this.document.defaultView;
    view?.addEventListener('resize', this.layout, { signal });
    view?.visualViewport?.addEventListener('resize', this.layout, { signal });
    view?.visualViewport?.addEventListener('scroll', this.layout, { signal });
  }

  /** 實際移動游標才開啟提示，避免 Escape 後被自動產生的 pointerenter 重開。 */
  protected hover(event: PointerEvent, item: SummaryLootItemView): void {
    if (event.pointerType === 'touch') return;
    if (this.hovered && this.active()?.anchor === event.currentTarget) return;
    this.hovered = true;
    this.show(event, item);
  }

  /** 讓指標停在提示上以閱讀或捲動內容。 */
  protected enterTip(): void {
    clearTimeout(this.closeTimer);
    this.hovered = true;
  }

  /** 離開圖示或提示時，給指標跨越間距的時間。 */
  protected leave(): void {
    this.hovered = false;
    this.scheduleClose();
  }

  /** 以目前戰利品為提示內容，點選時保留至下次關閉。 */
  protected show(event: Event, item: SummaryLootItemView, pin = false): void {
    clearTimeout(this.closeTimer);
    const anchor = event.currentTarget as HTMLElement;
    const previous = this.active();
    this.active.set({ anchor, item, pinned: pin || (previous?.anchor === anchor && previous.pinned) });
  }

  /** 指標與鍵盤焦點離開後關閉沒有固定的提示。 */
  protected scheduleClose(): void {
    clearTimeout(this.closeTimer);
    this.closeTimer = setTimeout(() => {
      const tip = this.active();
      if (tip && !tip.pinned && !this.hovered && !tip.anchor.matches(':focus-visible')) this.close();
    }, 150);
  }

  /** Escape 優先關閉提示，讓暫停畫面保持開啟。 */
  private readonly onEscape = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.repeat || !this.active() ||
      this.document.querySelector('dialog[open]')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    this.close();
  };

  /** 點擊提示和圖示以外的區域時關閉提示。 */
  private readonly onOutside = (event: PointerEvent): void => {
    const tip = this.active();
    const target = event.target as Node | null;
    if (tip && !tip.anchor.contains(target) && !this.panel()?.nativeElement.contains(target)) this.close();
  };

  /** 清除目前提示及指標狀態。 */
  private close(): void {
    clearTimeout(this.closeTimer);
    this.hovered = false;
    this.active.set(null);
  }

  /** 使用共用定位器，讓提示避開視窗邊緣。 */
  private readonly layout = (): void => {
    const tip = this.active();
    const panel = this.panel()?.nativeElement;
    if (!tip || !panel) return;
    // 兩排圖示各朝外側展開提示，避免遮住另一排。
    const first = tip.anchor.parentElement?.firstElementChild;
    const lowerRow = first instanceof HTMLElement && tip.anchor.offsetTop > first.offsetTop;
    layoutRoTooltip(tip.anchor, panel, lowerRow ? 'below' : 'above');
  };
}
