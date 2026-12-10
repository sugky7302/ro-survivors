import {
  afterNextRender, ChangeDetectionStrategy, Component, computed, ElementRef, inject, input,
  output, signal, viewChild,
} from '@angular/core';
import type { AccountStash, GearInstance } from '@entities/account-stash';
import {
  canCardFitGearSlot, cardNameKey, getCardById, getExpandedCardById,
  listCardsByFilter, listExpandedCards, scoreCard, type CardDefinition,
} from '@entities/card';
import type { Character } from '@entities/character';
import { formatKeyedGearName, getEquipmentById } from '@entities/item';
import { buildGearTooltip } from '@features/inspect-gear';
import { ExpandedContentSetting } from '@features/settings';
import { AssetManifestService } from '@shared/lib/assets';
import { TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { RoGearIconComponent, RoButtonDirective, RoQualityTooltipDirective, type QualityTooltipContent } from '@shared/ui';
import { cardPanelEffects, cardPanelImage, gearCardSlots } from '../model/card-panel-details';

/** 供角色視窗各分頁嵌入的插卡詳情，共用庫存、選擇與卡片提示。 */
@Component({
  selector: 'ro-card-socket-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoGearIconComponent, RoButtonDirective, RoQualityTooltipDirective, TranslatePipe],
  template: `
    <header class="sock-heading">
      <h2 #heading tabindex="-1">{{ 'card.socket.title' | translate }}</h2>
      <button type="button" roButton size="small" (click)="closed.emit()">{{ 'card.panel.done' | translate }}</button>
    </header>

    <div class="sock-gear-head" tabindex="0" [roQualityTooltip]="gearTooltip()">
      <ro-gear-icon [itemId]="gear().itemId" [quality]="gear().quality" size="small" />
      <b>{{ gearName() }}</b>
    </div>

    <div class="sock-row">
      @for (slotCardId of slots(); track $index) {
        <button
          type="button"
          class="sock"
          [class.filled]="slotCardId !== null"
          [class.sel]="activeIndex() === $index"
          [attr.aria-pressed]="activeIndex() === $index"
          [roQualityTooltip]="slotCardId === null ? null : tooltip(slotCardId)"
          (click)="selectedIndex.set($index)"
        >
          @if (slotCardId !== null) {
            @if (cardImage(slotCardId); as img) {
              <img [src]="img" alt="" />
            }
            <span>{{ cardName(slotCardId) }}</span>
          } @else {
            <span class="muted-small">#{{ $index + 1 }}</span>
          }
        </button>
      }
    </div>

    @if (gear().forge !== undefined) {
      <p class="muted-small">{{ 'card.socket.forgeAtJeweler' | translate }}</p>
    } @else {
      @if (activeCard() !== null) {
        <div class="sock-remove-bar">
          <button type="button" roButton size="small" (click)="removed.emit(activeIndex())">
            {{ 'equipment.actions.unequip' | translate }}
          </button>
        </div>
      }
      <div class="sock-candidates">
        @for (entry of candidates(); track entry.card.id) {
          <button
            type="button"
            class="sock-cand"
            [attr.data-card-id]="entry.card.id"
            [attr.aria-disabled]="entry.blocked ? 'true' : null"
            [roQualityTooltip]="tooltip(entry.card.id)"
            (click)="insert(entry.card.id, entry.blocked)"
          >
            <span class="quality-name" [attr.data-quality]="entry.card.tier - 1">{{ cardName(entry.card.id) }}</span>
            <span class="muted-small">GS +{{ entry.score }} · ×{{ entry.count }}</span>
            @if (entry.blocked; as reason) {
              <small class="sock-reason">{{ reason }}</small>
            }
          </button>
        } @empty {
          <div class="muted-small">{{ 'character.cards.emptySocket' | translate }}</div>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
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
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 8px 0;
    }

    .sock {
      width: 96px;
      min-height: 76px;
      padding: 6px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 4px;
      cursor: pointer;
      font: inherit;
      font-size: var(--fs-xs);
      color: var(--ro-text);
      background: light-dark(#faf6fc, var(--ro-magic-panel));
      border: 1px dashed #b8a0c8;
      border-radius: 10px;
    }

    .sock.filled {
      border-style: solid;
      background: var(--ro-surface);
    }

    .sock.sel {
      border-color: var(--ro-blue-2);
      box-shadow: 0 0 0 2px rgba(58, 91, 180, 0.35);
    }

    .sock img {
      width: 40px;
      height: 52px;
      border-radius: 4px;
      object-fit: cover;
    }

    .sock-remove-bar {
      margin-bottom: 8px;
    }

    .sock-candidates {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 200px;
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

    .sock-cand[aria-disabled="true"] {
      cursor: default;
      background: var(--ro-surface);
    }

    .sock-reason {
      flex-basis: 100%;
      color: var(--ro-muted);
    }

    :is(.sock, .sock-cand):focus-visible {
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

  readonly gear = input.required<GearInstance>();
  readonly stock = input.required<AccountStash['cards']>();
  readonly job = input.required<Character['job']>();
  readonly closed = output<void>();
  readonly inserted = output<{ readonly slotIndex: number; readonly cardId: number }>();
  readonly removed = output<number>();

  protected readonly slots = computed(() => gearCardSlots(this.gear()));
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
    const activeCard = this.activeCard();

    return cards.filter(({ id }) => (stock[id] ?? 0) > 0).map((card) => {
      const compatible = canCardFitGearSlot(card, def.slot);
      const blocked = compatible
        ? (card.id === activeCard ? this.i18n.t('card.socket.alreadyInSlot') : null)
        : this.i18n.t('card.socket.incompatibleSlot', { slot: this.slotName(card) });
      return { card, count: stock[card.id] ?? 0, score: scoreCard(card, job), blocked };
    }).sort((a, b) => Number(!!a.blocked) - Number(!!b.blocked) || b.score - a.score);
  });

  /** 面板取代原詳情後，讓鍵盤從插卡標題繼續操作。 */
  constructor() {
    afterNextRender(() => this.heading()?.nativeElement.focus());
  }

  /** 只送出仍可選取的卡片，並保留實際選取的欄位。 */
  protected insert(cardId: number, blocked: string | null): void {
    if (!blocked) this.inserted.emit({ slotIndex: this.activeIndex(), cardId });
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

  /** 提供已插卡的卡片立繪。 */
  protected cardImage(cardId: number): string | null {
    return cardPanelImage(cardId, this.manifest.manifest());
  }
}
