import {
  afterNextRender, ChangeDetectionStrategy, Component, computed, ElementRef, inject, input,
  output, signal, viewChild,
} from '@angular/core';
import type { AccountStash, GearInstance } from '@game/inventory';
import {
  canCardFitGearSlot, cardNameKey, getCardById, getExpandedCardById, listCardsByFilter, listExpandedCards,
  scoreCard, type CardDefinition,
} from '@game/items';
import type { Character } from '@game/characters';
import { formatKeyedGearName } from '@web/ui/item';
import { getEquipmentById } from '@game/equipment';
import { buildGearTooltip, cardSlotRow } from '@web/ui/inspect-gear';
import { ExpandedContentSetting } from '@web/adapters/settings';
import { AssetManifestService } from '@web/adapters/assets';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import {
  RoGearIconComponent, RoGearSocketRowComponent, RoButtonDirective, RoQualityTooltipDirective, type QualityTooltipContent,
} from '@web/ui/controls';
import { cardPanelEffects, gearCardSlots } from '../model/card-panel-details';

/** 供角色視窗各分頁嵌入的插卡詳情，共用庫存、選擇與卡片提示。 */
@Component({
  selector: 'ro-card-socket-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoGearIconComponent, RoGearSocketRowComponent, RoButtonDirective, RoQualityTooltipDirective, TranslatePipe],
  template: `
    <header class="sock-heading">
      <h2 #heading tabindex="-1">{{ 'card.socket.title' | translate }}</h2>
      <button type="button" roButton size="small" (click)="closed.emit()">{{ 'card.panel.done' | translate }}</button>
    </header>

    <div class="sock-gear-head" tabindex="0" [roQualityTooltip]="gearTooltip()">
      <ro-gear-icon [itemId]="gear().itemId" [quality]="gear().quality" [size]="inventoryView() ? 'large' : 'small'" />
      <div>
        <b class="quality-name" [attr.data-quality]="gear().quality ?? 0">{{ gearName() }}</b>
        @if (inventoryView()) { <small>{{ gearTooltip().body?.subtitle }}</small> }
      </div>
      @if (inventoryView()) { <span class="inv-count">{{ gearTooltip().body?.detailFooter?.badge }}</span> }
    </div>

    <div class="sock-row">
      @for (row of slotRows(); track $index) {
        <ro-gear-socket-row
          [row]="row" [selectable]="true" [selected]="activeIndex() === $index"
          [tooltip]="slots()[$index] === null ? null : tooltip(slots()[$index]!)"
          (activated)="selectedIndex.set($index)"
        />
      }
    </div>

    @if (activeCard() !== null) {
      <div class="sock-remove-bar">
        @if (inventoryView()) {
          <div>
            <b>{{ cardName(activeCard()!) }}</b>
            <small>{{ 'character.inventory.returnHint' | translate }}</small>
          </div>
        }
        <button type="button" roButton size="small" (click)="removed.emit(activeIndex())">
          {{ 'equipment.actions.unequip' | translate }}
        </button>
      </div>
    } @else if (inventoryView()) {
      <small>{{ 'character.inventory.insertHint' | translate: { n: activeIndex() + 1 } }}</small>
    }
    @if (inventoryView()) {
      <div class="inv-slot-heading">
        <h3>{{ 'character.inventory.availableCards' | translate }} <span class="inv-count">{{ candidates().length }}</span></h3>
        <small>{{ (activeCard() === null ? 'character.inventory.scoreOrder' : 'character.inventory.replaceHint') | translate }}</small>
      </div>
    }
    <div class="sock-candidates">
      @for (entry of candidates(); track entry.card.id) {
        <button
          type="button"
          class="sock-cand"
          [attr.data-card-id]="entry.card.id"
          [roQualityTooltip]="tooltip(entry.card.id)"
          (click)="insert(entry.card.id)"
        >
          @if (entry.preview?.icon; as art) { <img [src]="art" alt="" /> }
          <span class="candidate-copy">
            <span class="quality-name" [attr.data-quality]="entry.card.tier - 1">{{ cardName(entry.card.id) }}</span>
            @if (entry.preview?.bonus; as bonus) { <small>{{ bonus }}</small> }
          </span>
          <span class="muted-small">GS +{{ entry.score }} · ×{{ entry.count }}</span>
        </button>
      } @empty {
        <div class="muted-small">{{ 'character.cards.emptySocket' | translate }}</div>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
      max-width: 300px;
    }
    :host-context(ro-equip-tab),
    :host-context(ro-inv-tab) {
      max-width: none;
    }
    .sock-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 8px;
    }
    .sock-heading h2 {
      font-size: var(--fs-sm);
      color: var(--ro-blue-3);
      margin: 0;
    }
    .muted-small {
      color: var(--ro-muted);
      font-size: var(--fs-xs);
    }
    .sock-gear-head {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 8px;
    }


    .sock-row {
      display: grid;
      gap: 3px;
      margin: 8px 0;
    }

    .sock-remove-bar {
      margin-bottom: 8px;
    }

    .sock-candidates {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 240px;
      overflow-y: auto;
    }

    .sock-cand {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      min-height: 26px;
      gap: 2px 6px;
      text-align: start;
      padding: 6px 8px;
      border-radius: 8px;
      border: 1px solid var(--ro-line);
      background: var(--ro-panel);
      cursor: pointer;
      font: inherit;
      font-size: var(--fs-xs);
      font-weight: 800;
    }

    .sock-cand:not([aria-disabled]):hover {
      border-color: var(--ro-blue-1);
      background: light-dark(#edf3ff, var(--ro-surface));
    }

    .sock-cand:focus-visible {
      outline: 2px solid var(--ro-blue-2);
      outline-offset: -2px;
    }
  `,
})
export class CardSocketPanelComponent {
  private readonly manifest = inject(AssetManifestService);
  private readonly i18n = inject(TranslateService);
  private readonly expandedContent = inject(ExpandedContentSetting);
  private readonly heading = viewChild<ElementRef<HTMLHeadingElement>>('heading');

  readonly inventoryView = input(false);
  readonly gear = input.required<GearInstance>();
  readonly stock = input.required<AccountStash['cards']>();
  readonly job = input.required<Character['job']>();
  readonly closed = output<void>();
  readonly inserted = output<{ readonly slotIndex: number; readonly cardId: number }>();
  readonly removed = output<number>();

  protected readonly slots = computed(() => gearCardSlots(this.gear()));
  protected readonly slotRows = computed(() => this.slots().map((id, index) => {
    const row = cardSlotRow(id, this.manifest.manifest(), (key, args) => this.i18n.t(key, args));
    if (!this.inventoryView()) return row;
    return { ...row, label: this.i18n.t('character.inventory.slot', { n: index + 1 }) + '\n' + row.label };
  }));
  protected readonly selectedIndex = signal<number | null>(null);
  protected readonly activeIndex = computed(() => {
    const selected = this.selectedIndex();
    const slots = this.slots();
    if (selected !== null && selected < slots.length) return selected;
    return Math.max(0, slots.indexOf(null));
  });
  protected readonly activeCard = computed(() => this.slots()[this.activeIndex()] ?? null);
  protected readonly gearName = computed(() => formatKeyedGearName(
    this.gear(), (key) => this.i18n.t(key), this.i18n.locale(),
  ));
  protected readonly gearTooltip = computed(() => buildGearTooltip(
    this.gear(), this.job(), this.manifest.manifest(),
    (key, args) => this.i18n.t(key, args), this.i18n.locale(),
  ));
  protected readonly candidates = computed(() => {
    const def = getEquipmentById(this.gear().itemId);
    if (!def || this.slots().length === 0) return [];

    const expanded = this.expandedContent.enabled();
    const cards = expanded ? [...listCardsByFilter('all'), ...listExpandedCards()] : listCardsByFilter('all');
    const stock = this.stock();
    const job = this.job();

    return cards
      .filter((card) => (stock[card.id] ?? 0) > 0 && canCardFitGearSlot(card, def.slot))
      .map((card) => ({
        card, count: stock[card.id] ?? 0, score: scoreCard(card, job),
        preview: this.inventoryView()
          ? cardSlotRow(card.id, this.manifest.manifest(), (key, args) => this.i18n.t(key, args))
          : null,
      }))
      .sort((a, b) => b.score - a.score);
  });

  /** 面板取代原詳情後，讓鍵盤從插卡標題繼續操作。 */
  constructor() {
    afterNextRender(() => this.heading()?.nativeElement.focus());
  }

  /** 只送出仍可選取的卡片，並保留實際選取的欄位。 */
  protected insert(cardId: number): void {
    this.inserted.emit({ slotIndex: this.activeIndex(), cardId });
  }

  /** 已插入的舊卡片仍能以 ID 識別。 */
  protected cardName(cardId: number): string {
    const card = getCardById(cardId) ?? getExpandedCardById(cardId);
    return card ? this.i18n.t(cardNameKey(cardId)) : `#${cardId}`;
  }

  /** 用卡片冊的效果和部位語系鍵呈現候選及已插入卡片。 */
  protected tooltip(cardId: number): QualityTooltipContent | null {
    const card = getCardById(cardId) ?? getExpandedCardById(cardId);
    if (!card) return null;
    const { bonusTexts, expandedExtraTexts } = cardPanelEffects(card, this.expandedContent.enabled());
    return {
      title: this.cardName(cardId),
      quality: card.tier - 1,
      body: {
        subtitle: this.slotName(card),
        lines: [...bonusTexts, ...expandedExtraTexts].map((key) => this.i18n.t(key)),
      },
    };
  }

  /** 顯示卡片所適用的裝備部位。 */
  private slotName(card: CardDefinition): string {
    return this.i18n.t(`card.filter.${card.compound}`);
  }
}
