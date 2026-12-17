/**
 * 角色面板 — 卡片冊分頁（#cp-tab-cards）與插卡入口。
 * 支援 8 部位篩選、卡片詳情檢視、以及免費對已穿戴或指定裝備進行卡片插拔。
 */

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
  type TemplateRef,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import type { AccountStash, GearInstance } from '@game/inventory';
import {
  CARD_FILTER_SLOTS, cardNameKey, canCardFitGearSlot, getCardById, getExpandedCardById, listCardsByFilter,
  listExpandedCards, scoreCard, type CardDefinition, type CardFilterSlot, type ExpandedCardDefinition,
} from '@game/items';
import type { Character } from '@game/characters';
import { formatKeyedGearName } from '@web/ui/item';
import { getEquipmentById } from '@game/equipment';
import { ExpandedContentSetting } from '@web/adapters/settings';
import { AssetManifestService } from '@web/adapters/assets';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import { RoButtonDirective, RoQualityTooltipDirective } from '@web/ui/controls';
import { cardPanelEffects, cardPanelImage, gearCardSlots } from '../model/card-panel-details';

/** 卡片分類的翻譯 key。 */
const CARD_FILTER_KEYS: Readonly<Record<CardFilterSlot, string>> = {
  all: 'card.filter.all',
  weapon: 'card.filter.weapon',
  headgear: 'card.filter.headgear',
  armor: 'card.filter.armor',
  shield: 'card.filter.shield',
  garment: 'card.filter.garment',
  shoes: 'card.filter.shoes',
  accessory: 'card.filter.accessory',
};

interface OwnedCardVm {
  readonly card: CardDefinition;
  readonly count: number;
  readonly score: number;
  readonly imageUrl: string | null;

  readonly bonusTexts: readonly string[];
  readonly expandedExtraTexts: readonly string[];
}


/** 在角色面板中顯示持有卡片與篩選結果。 */
@Component({
  selector: 'ro-cards-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoButtonDirective, RoQualityTooltipDirective, NgTemplateOutlet, TranslatePipe],
  template: `
    <div class="browse-layout">
      <div class="inv-box">
        <div class="box-title">
          <span>{{ 'character.tabs.cards' | translate }}</span>
          <span class="count-pill">{{ ownedCards().length }}</span>
        </div>

        <div class="inv-filters">
          @for (flt of filterSlots; track flt.id) {
            <button
              type="button"
              class="pill-btn"
              [class.active]="activeFilter() === flt.id"
              [class.dim]="activeFilter() !== flt.id && filterCounts()[flt.id] === 0"
              [disabled]="flt.id !== 'all' && filterCounts()[flt.id] === 0"
              (click)="activeFilter.set(flt.id)"
            >
              {{ filterLabelKey(flt.id) | translate }} <small>{{ filterCounts()[flt.id] }}</small>
            </button>
          }
        </div>

        <div class="card-grid">
          @for (entry of ownedCards(); track entry.card.id) {
            <button
              type="button"
              class="card-cell"
              [class.sel]="selectedCard()?.card?.id === entry.card.id"
              [class.unowned]="entry.count === 0"
              [attr.data-card-id]="entry.card.id"
              [attr.data-quality]="entry.card.tier - 1"
              [attr.aria-label]="(cardName(entry.card.id)) + ' · T' + entry.card.tier"
              [roQualityTooltip]="{ title: (cardName(entry.card.id)), quality: entry.card.tier - 1 }"
              (click)="selectedCardId.set(entry.card.id)"
            >
              @if (entry.imageUrl) {
                <img [src]="entry.imageUrl" alt="" />
              } @else {
                <span class="card-fallback">{{ cardName(entry.card.id) }}</span>
              }
              <span class="qty-badge">×{{ entry.count }}</span>
            </button>
          } @empty {
            <div class="muted-empty">
              {{ (activeFilter() === 'all' ? 'character.cards.empty' : 'character.cards.emptyFilter') | translate }}
            </div>
          }
        </div>
      </div>

      <div class="inv-box browse-detail quality-card">
        @if (socketPanel(); as panel) {
          <ng-container [ngTemplateOutlet]="panel" />
        } @else if (selectedCard(); as entry) {
          <div class="card-detail-head">
            @if (entry.imageUrl) {
              <img class="card-art" [class.unowned]="entry.count === 0" [src]="entry.imageUrl" alt="" />
            }
            <div>
              <b class="card-title quality-name" [attr.data-quality]="entry.card.tier - 1">
                {{ cardName(entry.card.id) }}
              </b><span class="card-qty">×{{ entry.count }}</span>
              <div class="muted-small">
                {{ filterLabelKey(entry.card.compound) | translate }} · GS +{{ entry.score }}
              </div>
            </div>
          </div>

          <ul class="bonus-list">
            @for (text of entry.bonusTexts; track $index) {
              <li>{{ text | translate }}</li>
            }
            @for (text of entry.expandedExtraTexts; track $index) {
              <li class="exp-extra-line">{{ text | translate }}</li>
            }
          </ul>

          <div class="sub-head">{{ 'character.tabs.equipment' | translate }}</div>
          <div class="compat-list">
            @for (gear of compatibleEquippedGear(); track gear.uid) {
              <div class="compat-row">
                <span class="compat-name">{{ gearDisplayName(gear) }}</span>
                <button
                  type="button"
                  roButton
                  size="small"
                  variant="primary"
                  [attr.data-open-card-socket]="gear.uid"
                  (click)="openSocketForGear.emit(gear.uid)"
                >
                  {{ 'card.socket.title' | translate }}
                </button>
              </div>
            } @empty {
              <div class="muted-empty">—</div>
            }
          </div>
        } @else {
          <div class="muted-empty">—</div>
        }
      </div>
    </div>

  `,
  styles: `
    .browse-layout {
      display: grid;
      grid-template-columns: 2fr 1fr;
      gap: 10px;
      align-items: start;
    }

    .inv-box.quality-card { background: var(--item-card-surface); color: var(--item-card-text); }
    .inv-box {
      padding: 10px;
      border-radius: 12px;
      background: var(--ro-surface);
      border: 1px solid var(--ro-line);
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .box-title {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-weight: 900;
      color: var(--ro-blue-3);
      font-size: var(--fs-sm);
      border-bottom: 1px solid var(--ro-line);
      padding-bottom: 4px;
    }

    .count-pill {
      font-size: var(--fs-xs);
      color: var(--ro-muted);
    }

    .inv-filters {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }

    .pill-btn {
      border: 1px solid var(--ro-line);
      background: var(--ro-panel);
      color: var(--ro-text);
      font: inherit;
      font-size: var(--fs-xs);
      font-weight: 800;
      padding: 3px 9px;
      border-radius: 999px;
      cursor: pointer;
    }

    .pill-btn.active {
      background: var(--ro-blue-fill);
      border-color: var(--ro-blue-3);
      color: #fff;
    }

    .pill-btn.dim {
      opacity: 0.55;
    }

    .pill-btn small {
      font-size: var(--fs-xs);
      font-weight: 700;
      opacity: 0.75;
    }

    .card-cell[data-quality] {
      border-color: var(--quality-border);
      outline: 1px solid var(--quality-border);
      outline-offset: -1px;
    }

    .card-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(64px, 1fr));
      gap: 6px;
      max-height: 360px;
      overflow-y: auto;
    }

    /* 沒有卡片時的空狀態文字要橫跨整個格線，不要被擠成一行一字。 */
    .card-grid > .muted-empty {
      grid-column: 1 / -1;
      line-height: 1.5;
      padding: 4px 2px;
    }

    .card-cell {
      position: relative;
      height: 82px;
      border-radius: 9px;
      border: 1px solid var(--ro-slot-border);
      background: light-dark(#faf6fc, var(--ro-magic-panel));
      padding: 3px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .card-cell img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      border-radius: 6px;
    }

    .card-cell.sel {
      border-color: var(--ro-blue-2);
      box-shadow: 0 0 0 2px rgba(58, 91, 180, 0.3);
    }

    .card-cell.unowned img,
    .card-art.unowned {
      opacity: 0.45;
      filter: grayscale(0.75);
    }

    .card-cell.unowned .qty-badge {
      background: rgba(90, 96, 114, 0.72);
    }

    .card-fallback {
      font-size: 10px;
      text-align: center;
    }

    .qty-badge {
      position: absolute;
      right: 3px;
      bottom: 2px;
      font-size: 10px;
      font-weight: 900;
      color: #fff;
      background: rgba(36, 48, 79, 0.82);
      padding: 0 4px;
      border-radius: 5px;
    }

    .card-detail-head {
      display: flex;
      gap: 10px;
      align-items: center;
    }

    .card-art {
      width: 56px;
      height: 74px;
      object-fit: cover;
      border-radius: 6px;
      border: 1px solid var(--ro-line);
    }

    .card-qty { margin-inline-start: 6px; font-size: var(--fs-sm); font-weight: 900; color: var(--ro-muted); }

    .card-title {
      color: var(--quality-light-ink);
      font-size: var(--fs-md);
    }

    .muted-small,
    .muted-empty {
      font-size: var(--fs-xs);
      color: var(--ro-muted);
    }

    .bonus-list {
      margin: 0;
      padding-left: 16px;
      font-size: var(--fs-xs);
    }

    .sub-head {
      font-weight: 900;
      font-size: var(--fs-xs);
      color: var(--ro-blue-3);
      margin-top: 4px;
    }

    .compat-list {
      display: flex;
      flex-direction: column;
      gap: 5px;
    }

    .compat-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 4px 6px;
      border-radius: 8px;
      background: var(--ro-panel);
      border: 1px solid var(--ro-line);
      font-size: var(--fs-xs);
    }

    .compat-name {
      font-weight: 800;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    @media (max-width: 720px) {
      .browse-layout {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class CardsTabComponent {
  private readonly manifestService = inject(AssetManifestService);
  private readonly i18n = inject(TranslateService);
  private readonly expandedContent = inject(ExpandedContentSetting);

  readonly character = input.required<Character>();
  readonly stash = input.required<AccountStash>();
  /** 角色視窗交給右側詳情顯示的插卡面板。 */
  readonly socketPanel = input<TemplateRef<unknown> | null>(null);

  readonly openSocketForGear = output<string>();

  readonly filterSlots = CARD_FILTER_SLOTS;
  readonly activeFilter = signal<CardFilterSlot>('all');
  readonly selectedCardId = signal<number | null>(null);

  readonly ownedCards = computed<readonly OwnedCardVm[]>(() => {
    const stock = this.stash().cards;
    const job = this.character().job;
    const filter = this.activeFilter();
    const expandedOn = this.expandedContent.enabled();
    // 使用者 2026-12-08：卡片冊只列玩家真正擁有的卡片（擴充卡片同樣要有庫存），
    // 尚未獲得的卡片不預先列出，也不再標示擴充來源。
    const toEntry = (card: CardDefinition | ExpandedCardDefinition): OwnedCardVm => ({
      card,
      count: stock[card.id] ?? 0,
      score: scoreCard(card, job),
      imageUrl: this.cardImage(card.id),
      ...cardPanelEffects(card, expandedOn),
    });
    const baseEntries: OwnedCardVm[] = listCardsByFilter(filter)
      .filter((card) => (stock[card.id] ?? 0) > 0)
      .map(toEntry);
    const expandedEntries: OwnedCardVm[] = this.expandedCardsForFilter(filter)
      .filter((card) => (stock[card.id] ?? 0) > 0)
      .map(toEntry);
    return [...baseEntries, ...expandedEntries].sort(
      (a, b) => Number(b.count > 0) - Number(a.count > 0) || b.score - a.score || a.card.id - b.card.id,
    );
  });

  readonly filterCounts = computed(() => {
    const stock = this.stash().cards;
    return Object.fromEntries(CARD_FILTER_SLOTS.map((slot) => [
      slot.id,
      listCardsByFilter(slot.id).filter((card) => (stock[card.id] ?? 0) > 0).length +
        this.expandedCardsForFilter(slot.id).filter((card) => (stock[card.id] ?? 0) > 0).length,
    ])) as Record<CardFilterSlot, number>;
  });

  readonly selectedCard = computed<OwnedCardVm | null>(() => {
    const list = this.ownedCards();
    const id = this.selectedCardId();
    if (id !== null) {
      const found = list.find((c) => c.card.id === id);
      if (found) return found;
    }
    return list[0] ?? null;
  });

  readonly compatibleEquippedGear = computed<readonly GearInstance[]>(() => {
    const entry = this.selectedCard();
    if (!entry || entry.count <= 0) return [];
    const equippedUids = new Set(Object.values(this.character().equipped));
    return this.stash().inventory.filter((gear) => {
      if (!equippedUids.has(gear.uid)) return false;
      const def = getEquipmentById(gear.itemId);
      if (!def) return false;
      return gearCardSlots(gear).length > 0 && canCardFitGearSlot(entry.card, def.slot);
    });
  });

  filterLabelKey(slot: CardFilterSlot): string {
    return CARD_FILTER_KEYS[slot];
  }

  gearDisplayName(gear: GearInstance): string {
    return formatKeyedGearName(gear, (key) => this.i18n.t(key), this.i18n.locale());
  }

  /** 讀取卡片冊使用的立繪。 */
  cardImage(cardId: number): string | null {
    return cardPanelImage(cardId, this.manifestService.manifest());
  }

  /** 顯示卡片名稱，保留未知卡片的 ID。 */
  cardName(cardId: number): string {
    const def = getCardById(cardId) ?? getExpandedCardById(cardId);
    return def ? this.i18n.t(cardNameKey(cardId)) : `#${cardId}`;
  }

  private expandedCardsForFilter(filter: CardFilterSlot): readonly ExpandedCardDefinition[] {
    if (!this.expandedContent.enabled()) return [];
    const all = listExpandedCards();
    return filter === 'all' ? all : all.filter((card) => card.compound === filter);
  }

}
