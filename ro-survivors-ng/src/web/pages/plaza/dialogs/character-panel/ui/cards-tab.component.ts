/**
 * 角色面板 — 卡片冊分頁（#cp-tab-cards）與插卡入口。
 * 支援 8 部位篩選、卡片詳情檢視、以及免費對已穿戴或指定裝備進行卡片插拔。
 */

import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  Injector,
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
import { formatKeyedGearName, GEAR_SLOT_LABEL_KEYS } from '@web/ui/item';
import { getRarityByIndex } from '@web/shared/rarity';
import { getEquipmentById } from '@game/equipment';
import { ExpandedContentSetting } from '@web/adapters/settings';
import { AssetManifestService } from '@web/adapters/assets';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import { RoButtonDirective, RoGearIconComponent, RoQualityTooltipDirective } from '@web/ui/controls';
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

/** 持有卡片的顯示資料，包含張數、職業分數與已依擴充設定整理的效果鍵。 */
interface OwnedCardVm {
  readonly card: CardDefinition;
  readonly count: number;
  readonly score: number;
  readonly imageUrl: string | null;

  readonly bonusTexts: readonly string[];
  readonly expandedExtraTexts: readonly string[];
}


/** 可插入選取卡片的已穿戴裝備。sockets 依孔位順序以 ◆（已插卡）與 ◇（空孔）表示。 */
interface CompatibleGearVm {
  readonly gear: GearInstance;
  readonly name: string;
  readonly rarityCls: string;
  readonly slotLabelKey: string;
  readonly sockets: string;
  readonly filled: number;
  readonly total: number;
}

/** 在角色面板中顯示持有卡片與篩選結果。 */
@Component({
  selector: 'ro-cards-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoButtonDirective, RoGearIconComponent, RoQualityTooltipDirective, NgTemplateOutlet, TranslatePipe],
  template: `
    <div class="browse-layout">
      <div class="panel album" #album>
        <div class="heading">
          <span>{{ 'character.cards.album' | translate }}</span>
          <span class="count-pill">{{ 'character.cards.kinds' | translate: { count: filterCounts().all } }}</span>
          <span class="owned">{{ 'character.cards.owned' | translate: { count: ownedCopies() } }}</span>
        </div>

        <div class="inv-filters">
          @for (flt of filterSlots; track flt.id) {
            <button
              type="button"
              roButton
              size="small"
              class="pill-btn"
              [variant]="activeFilter() === flt.id ? 'primary' : 'default'"
              [attr.aria-pressed]="activeFilter() === flt.id"
              [disabled]="flt.id !== 'all' && filterCounts()[flt.id] === 0"
              (click)="activeFilter.set(flt.id); grid.scrollTop = 0"
            >
              {{ filterLabelKey(flt.id) | translate }} <small>{{ filterCounts()[flt.id] }}</small>
            </button>
          }
        </div>

        <div class="card-grid" #grid>
          @for (entry of ownedCards(); track entry.card.id) {
            <button
              type="button"
              class="card-cell"
              [class.sel]="selectedCard()?.card?.id === entry.card.id"
              [attr.data-card-id]="entry.card.id"
              [attr.data-quality]="entry.card.tier - 1"
              [attr.aria-label]="(cardName(entry.card.id)) + ' · T' + entry.card.tier + ' · ×' + entry.count"
              [attr.aria-pressed]="selectedCard()?.card?.id === entry.card.id"
              [roQualityTooltip]="{ title: (cardName(entry.card.id)), quality: entry.card.tier - 1 }"
              (click)="selectCard(entry.card.id, album, detail)"
            >
              <span class="card-thumb">
                @if (entry.imageUrl) {
                  <img [src]="entry.imageUrl" alt="" loading="lazy" />
                } @else {
                  <span class="card-fallback">{{ cardName(entry.card.id) }}</span>
                }
                <span class="qty-badge">×{{ entry.count }}</span>
              </span>
              <span class="card-name">{{ cardName(entry.card.id) }}</span>
            </button>
          } @empty {
            <div class="muted-empty">
              {{ (activeFilter() === 'all' ? 'character.cards.empty' : 'character.cards.emptyFilter') | translate }}
            </div>
          }
        </div>
      </div>

      <div class="panel browse-detail" #detail>
        @if (socketPanel(); as panel) {
          <ng-container [ngTemplateOutlet]="panel" />
        } @else {
          <div class="heading">{{ 'character.cards.details' | translate }}</div>
          @if (selectedCard(); as entry) {
            <div class="art-box">
              @if (entry.imageUrl) {
                <img class="card-art" [src]="entry.imageUrl" alt="" />
              }
            </div>

            <div class="card-detail-head">
              <div class="card-ident">
                <b class="card-title quality-name" [attr.data-quality]="entry.card.tier - 1">
                  {{ cardName(entry.card.id) }}
                </b><span class="card-qty">×{{ entry.count }}</span>
                <div class="muted-small">{{ filterLabelKey(entry.card.compound) | translate }}</div>
              </div>
              <span class="count-pill">GS +{{ entry.score }}</span>
            </div>

            <ul class="bonus-list" tabindex="0">
              @for (text of entry.bonusTexts; track $index) {
                <li>{{ text | translate }}</li>
              }
              @for (text of entry.expandedExtraTexts; track $index) {
                <li class="exp-extra-line">{{ text | translate }}</li>
              }
            </ul>

            <div class="sub-head">{{ 'character.cards.compatible' | translate }}</div>
            <div class="compat-list">
              @for (row of compatibleRows(); track row.gear.uid) {
                <div class="compat-row">
                  <ro-gear-icon [itemId]="row.gear.itemId" [quality]="row.gear.quality" />
                  <div class="compat-info">
                    <b class="compat-name" [class]="row.rarityCls">{{ row.name }}</b>
                    <small>
                      {{ row.slotLabelKey | translate }}
                      <span class="sockets" role="img" [attr.aria-label]="row.filled + ' / ' + row.total">{{ row.sockets }}</span>
                    </small>
                  </div>
                  <button
                    type="button"
                    roButton
                    size="small"
                    variant="primary"
                    [attr.data-open-card-socket]="row.gear.uid"
                    (click)="openSocketForGear.emit(row.gear.uid)"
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
        }
      </div>
    </div>
  `,
  styles: `
    /* 可用區 1078×574px：卡片冊 674px、詳情 360px、間距 12px。 */
    :host {
      display: block;
      box-sizing: border-box;
      min-width: 0;
      padding: 14px 16px;
      container-type: inline-size;
    }

    .browse-layout {
      display: grid;
      grid-template-columns: minmax(0, 674fr) minmax(0, 360fr);
      grid-template-rows: 546px;
      gap: 12px;
    }

    .panel {
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
      min-width: 0;
      min-height: 0;
      overflow: hidden;
      padding: 12px 16px;
      border: 1px solid var(--ro-line);
      border-radius: 14px;
      background: var(--ro-surface);
    }

    .heading {
      display: flex;
      flex: none;
      align-items: center;
      gap: 9px;
      height: 32px;
      box-sizing: border-box;
      padding-bottom: 8px;
      border-bottom: 1px solid var(--ro-line);
      color: var(--ro-blue-3);
      font-size: var(--fs-lg);
      font-weight: 900;
    }

    .count-pill {
      flex: none;
      padding: 2px 9px;
      border-radius: 10px;
      background: var(--ro-selected);
      color: var(--ro-blue-2);
      font-size: var(--fs-md);
      font-weight: 900;
      white-space: nowrap;
    }

    .owned {
      margin-inline-start: auto;
      color: var(--ro-muted);
      font-size: var(--fs-md);
      font-weight: 500;
    }

    .inv-filters {
      display: grid;
      flex: none;
      grid-template-columns: repeat(8, minmax(0, 1fr));
      gap: 6px;
      margin: 10px 0 12px;
    }

    .inv-filters .pill-btn {
      min-width: 0;
      min-height: 30px;
      margin: 0;
      padding: 0 4px;
      border-radius: 16px;
      font-size: 13px;
      white-space: normal;
      overflow-wrap: anywhere;
      line-height: 1.25;
    }

    .inv-filters .pill-btn:not(.primary) {
      background: var(--ro-panel);
      color: var(--ro-blue-3);
      box-shadow: none;
    }
    .inv-filters .pill-btn:disabled { opacity: 0.55; }
    .pill-btn small { font-size: inherit; }

    .card-grid {
      display: grid;
      flex: 1 1 0;
      grid-template-columns: repeat(6, minmax(0, 1fr));
      grid-auto-rows: 138px;
      align-content: start;
      gap: 9px 10px;
      min-height: 0;
      overflow-y: auto;
      overscroll-behavior: contain;
    }

    /* 沒有卡片時的空狀態文字要橫跨整個格線，不要被擠成一行一字。 */
    .card-grid > .muted-empty {
      grid-column: 1 / -1;
      line-height: 1.5;
      padding: 4px 2px;
    }

    .card-cell {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      box-sizing: border-box;
      min-width: 0;
      padding: 5px 3px 4px;
      border: 2px solid transparent;
      border-radius: 11px;
      background: var(--ro-panel);
      box-shadow: inset 0 0 0 1px var(--ro-slot-border);
      color: var(--ro-text);
      font: inherit;
      cursor: pointer;
    }

    .card-cell.sel {
      border-color: var(--ro-blue-2);
      background: var(--ro-selected);
    }

    .card-thumb {
      position: relative;
      display: flex;
      flex: none;
      width: min(81px, 100%);
      height: 108px;
    }

    .card-thumb img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      border-radius: 6px;
    }

    .card-fallback {
      align-self: center;
      width: 100%;
      font-size: var(--fs-xs);
      text-align: center;
      overflow-wrap: anywhere;
    }

    .card-name {
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: var(--fs-md);
      font-weight: 800;
    }

    .qty-badge {
      position: absolute;
      right: 3px;
      bottom: 3px;
      padding: 1px 6px;
      border-radius: 7px;
      background: rgba(29, 45, 77, 0.9);
      color: #fff;
      font-size: var(--fs-md);
      font-weight: 700;
    }

    .browse-detail { overflow-y: auto; }

    .art-box {
      display: flex;
      flex: none;
      align-items: center;
      justify-content: center;
      height: 207px;
      margin: 10px 0;
      border-radius: 11px;
      background: var(--ro-panel-2);
    }

    .card-art {
      width: 141px;
      height: 188px;
      object-fit: cover;
      border-radius: 8px;
      box-shadow: 0 3px 7px #213e7533;
    }

    .card-detail-head {
      display: flex;
      flex: none;
      align-items: center;
      gap: 8px;
    }

    .card-ident { flex: 1; min-width: 0; overflow-wrap: anywhere; }
    .card-title { color: var(--quality-light-ink); font-size: var(--fs-xl); }
    .card-qty { margin-inline-start: 10px; font-size: 13px; color: var(--ro-muted); }
    .muted-small { font-size: var(--fs-md); color: var(--ro-muted); }
    .muted-empty { font-size: 13px; color: var(--ro-muted); }

    .bonus-list {
      list-style: none;
      flex: 0 1 auto;
      min-height: 44px;
      overflow-y: auto;
      margin: 10px 0;
      padding: 9px 13px;
      border-radius: 10px;
      background: var(--ro-panel-2);
      color: var(--ro-blue-3);
      font-size: 13px;
      font-weight: 600;
      line-height: 23px;
    }

    .bonus-list li::before { content: '◆'; margin-inline-end: 10px; }

    .sub-head {
      flex: none;
      padding-bottom: 6px;
      border-bottom: 1px solid var(--ro-line);
      color: var(--ro-blue-3);
      font-size: var(--fs-lg);
      font-weight: 900;
    }

    /* 裝備列固定在詳情下方；部位多件時自行捲動。 */
    .compat-list {
      display: flex;
      flex: 0 0 auto;
      flex-direction: column;
      gap: 6px;
      max-height: 126px;
      overflow-y: auto;
      padding-top: 8px;
    }

    .compat-row {
      display: flex;
      flex: none;
      align-items: center;
      gap: 9px;
      padding: 8px 9px;
      border: 1px solid var(--ro-line);
      border-radius: 11px;
      font-size: 13px;
    }

    .compat-info { flex: 1; min-width: 0; }
    .compat-info b, .compat-info small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .compat-info small { color: var(--ro-muted); font-size: var(--fs-md); }
    .compat-row button { flex: none; margin: 0; }
    .sockets { margin-inline-start: 8px; color: light-dark(#9361c0, #debbf7); letter-spacing: 2px; }
    :is(.r0, .r1, .r2, .r3, .r4, .r5) { color: var(--quality-light-ink); }

    @container (max-width: 900px) {
      .inv-filters { grid-template-columns: repeat(4, minmax(0, 1fr)); }
      .card-grid { grid-template-columns: repeat(auto-fill, minmax(86px, 1fr)); }
    }

    @container (max-width: 700px) {
      .browse-layout {
        grid-template-columns: minmax(0, 1fr);
        grid-template-rows: 546px auto;
      }
      .browse-detail { min-height: 478px; max-height: 546px; overflow-y: auto; }
    }
  `,
})
/** 顯示持有卡片與相容的已穿戴裝備，插卡操作交由角色面板處理。 */
export class CardsTabComponent {
  private readonly injector = inject(Injector);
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

  /** 單欄時將選取結果捲入視窗，雙欄時維持卡片冊的瀏覽位置。 */
  protected selectCard(id: number, album: HTMLElement, detail: HTMLElement): void {
    this.selectedCardId.set(id);
    afterNextRender(() => {
      if (detail.offsetTop > album.offsetTop) detail.scrollIntoView({ block: 'nearest' });
    }, { injector: this.injector });
  }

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

  /** 持有卡片的總張數。擴充內容關閉時不計擴充卡片。 */
  readonly ownedCopies = computed(() => {
    const stock = this.stash().cards;
    return [...listCardsByFilter('all'), ...this.expandedCardsForFilter('all')]
      .reduce((total, card) => total + Math.max(0, stock[card.id] ?? 0), 0);
  });

  /** 相容裝備的名稱、穿戴部位與卡槽狀態。 */
  readonly compatibleRows = computed<readonly CompatibleGearVm[]>(() => {
    const equipped = Object.entries(this.character().equipped);
    return this.compatibleEquippedGear().map((gear) => {
      const slotId = equipped.find(([, uid]) => uid === gear.uid)![0] as keyof typeof GEAR_SLOT_LABEL_KEYS;
      const cards = gearCardSlots(gear);
      const filled = cards.filter((card) => card !== null).length;
      return {
        gear,
        name: this.gearDisplayName(gear),
        rarityCls: getRarityByIndex(gear.quality ?? 0).cls,
        // 兩個飾品欄需要編號才能區分。
        slotLabelKey: slotId === 'acc1' || slotId === 'acc2'
          ? `character.inventory.browse.${slotId}` : GEAR_SLOT_LABEL_KEYS[slotId],
        sockets: cards.map((card) => card === null ? '◇' : '◆').join(''),
        filled,
        total: cards.length,
      };
    });
  });

  /** 取得卡片適用部位的語系鍵。 */
  filterLabelKey(slot: CardFilterSlot): string {
    return CARD_FILTER_KEYS[slot];
  }

  /** 依目前語系顯示精煉等級與裝備名稱。 */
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
