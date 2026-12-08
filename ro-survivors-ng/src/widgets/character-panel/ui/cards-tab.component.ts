/**
 * 角色面板 — 卡片冊分頁（#cp-tab-cards）與卡片鑲嵌覆蓋視窗（#cp-sock）。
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
} from '@angular/core';
import type { AccountStash, GearInstance } from '@entities/account-stash';
import {
  CARD_FILTER_SLOTS,
  canCardFitGearSlot,
  getCardArtworkId,
  getCardArtworkPath,
  getCardById,
  getExpandedCardById,
  getOriginalCardExpandedStatusInflicts,
  isExpandedCard,
  listCardsByFilter,
  listExpandedCards,
  scoreCard,
  type CardDefinition,
  type CardFilterSlot,
  type ExpandedCardDefinition,
} from '@entities/card';
import type { Character } from '@entities/character';
import {
  formatItemDisplayName,
  getCardSlotCount,
  getEquipmentById,
  type GearAffix,
} from '@entities/item';
import { ExpandedContentSetting } from '@features/settings';
import {
  AssetManifestService,
  resolveAssetUrl,
  resolveManifestItemIconUrl,
} from '@shared/lib/assets';
import { ItemNamePipe, TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { RoButtonDirective, RoQualityTooltipDirective, RoWindowComponent } from '@shared/ui';

const CARD_FILTER_KEYS_ES: Readonly<Record<CardFilterSlot, string>> = {
  all: 'Todas',
  weapon: 'Arma',
  headgear: 'Cabeza',
  armor: 'Armadura',
  shield: 'Escudo',
  garment: 'Capa',
  shoes: 'Calzado',
  accessory: 'Accesorio',
};

interface OwnedCardVm {
  readonly card: CardDefinition;
  readonly count: number;
  readonly score: number;
  readonly imageUrl: string | null;
  readonly expanded: boolean;
  readonly bonusTexts: readonly string[];
  readonly expandedExtraTexts: readonly string[];
}

function collectCardBonusTexts(card: CardDefinition | ExpandedCardDefinition): readonly string[] {
  const texts = card.bonuses.map((b) => b.text);
  if ('attackModifiers' in card && card.attackModifiers) {
    for (const mod of card.attackModifiers) {
      if (mod.text) texts.push(mod.text);
    }
  }
  if ('defenseModifiers' in card && card.defenseModifiers) {
    for (const mod of card.defenseModifiers) {
      if (mod.text) texts.push(mod.text);
    }
  }
  if ('statusInflicts' in card && card.statusInflicts) {
    for (const mod of card.statusInflicts) {
      if (mod.text) texts.push(mod.text);
    }
  }
  if ('statusOnHitTaken' in card && card.statusOnHitTaken) {
    for (const mod of card.statusOnHitTaken) {
      if (mod.text) texts.push(mod.text);
    }
  }
  return texts;
}

@Component({
  selector: 'ro-cards-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoButtonDirective, RoQualityTooltipDirective, RoWindowComponent, ItemNamePipe, TranslatePipe],
  template: `
    <div class="browse-layout">
      <div class="inv-box">
        <div class="box-title">
          <span>{{ 'Cartas' | translate }}</span>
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
              [attr.aria-label]="(entry.card.name | itemName) + ' · T' + entry.card.tier"
              [roQualityTooltip]="{ title: (entry.card.name | itemName), quality: entry.card.tier - 1 }"
              (click)="selectedCardId.set(entry.card.id)"
            >
              @if (entry.imageUrl) {
                <img [src]="entry.imageUrl" alt="" />
              } @else {
                <span class="card-fallback">{{ entry.card.name | itemName }}</span>
              }
              @if (entry.expanded) {
                <span class="exp-badge">{{ 'Ampliado' | translate }}</span>
              }
              <span class="qty-badge">×{{ entry.count }}</span>
            </button>
          } @empty {
            <div class="muted-empty">—</div>
          }
        </div>
      </div>

      <div class="inv-box browse-detail">
        @if (selectedCard(); as entry) {
          <div class="card-detail-head">
            @if (entry.imageUrl) {
              <img class="card-art" [class.unowned]="entry.count === 0" [src]="entry.imageUrl" alt="" />
            }
            <div>
              <b class="card-title quality-name" [attr.data-quality]="entry.card.tier - 1">
                {{ entry.card.name | itemName }}
                @if (entry.expanded) {
                  <span class="exp-badge inline">{{ 'Ampliado' | translate }}</span>
                }
              </b>
              <div class="muted-small">
                {{ filterLabelKey(entry.card.compound) | translate }} · GS +{{ entry.score }} · ×{{ entry.count }}
              </div>
            </div>
          </div>

          <ul class="bonus-list">
            @for (text of entry.bonusTexts; track $index) {
              <li>{{ text | translate }}</li>
            }
            @for (text of entry.expandedExtraTexts; track $index) {
              <li class="exp-extra-line">
                <span class="exp-badge inline">{{ 'Ampliado' | translate }}</span>
                {{ text | translate }}
              </li>
            }
          </ul>

          <div class="sub-head">{{ 'Equipo' | translate }}</div>
          <div class="compat-list">
            @for (gear of compatibleEquippedGear(); track gear.uid) {
              <div class="compat-row">
                <span class="compat-name">{{ gearDisplayName(gear) }}</span>
                <button
                  type="button"
                  roButton
                  size="small"
                  variant="primary"
                  (click)="openSocketForGear.emit(gear.uid)"
                >
                  {{ 'Encajar cartas' | translate }}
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

    @if (socketGear(); as targetGear) {
      <div class="sock-overlay" data-click-audio-exception="backdrop" (click)="onSocketBackdropClick($event)">
        <ro-window
          class="sock-window"
          [windowTitle]="'Encajar cartas' | translate"
          [closable]="true"
          [closeLabel]="'Cerrar' | translate"
          (closed)="closeSocketOverlay.emit()"
        >
          <div class="sock-gear-head">
            @if (gearIconUrl(targetGear.itemId); as gUrl) {
              <img [src]="gUrl" alt="" />
            }
            <b>{{ gearDisplayName(targetGear) }}</b>
          </div>

          <div class="sock-row">
            @for (slotCardId of socketSlotsOf(targetGear); track $index) {
              <button
                type="button"
                class="sock"
                [class.filled]="slotCardId !== null"
                [class.sel]="activeSocketIndex() === $index"
                (click)="activeSocketIndex.set($index)"
              >
                @if (slotCardId !== null) {
                  @if (cardImage(slotCardId); as cImg) {
                    <img [src]="cImg" alt="" />
                  }
                  <span>{{ cardName(slotCardId) }}</span>
                } @else {
                  <span class="muted-small">#{{ $index + 1 }}</span>
                }
              </button>
            }
          </div>

          @if (activeSocketCardId() !== null) {
            <div class="sock-remove-bar">
              <button
                type="button"
                roButton
                size="small"
                (click)="unsocketCard.emit({ gearUid: targetGear.uid, slotIndex: activeSocketIndex() })"
              >
                {{ 'Quitar' | translate }}
              </button>
            </div>
          }

          <div class="sock-candidates">
            @for (entry of socketableCardsForTarget(); track entry.card.id) {
              <button
                type="button"
                class="sock-cand"
                (click)="
                  socketCard.emit({
                    gearUid: targetGear.uid,
                    slotIndex: activeSocketIndex(),
                    cardId: entry.card.id,
                  })
                "
              >
                <span class="quality-name" [attr.data-quality]="entry.card.tier - 1">{{ entry.card.name | itemName }}</span>
                <span class="muted-small">GS +{{ entry.score }} · ×{{ entry.count }}</span>
              </button>
            } @empty {
              <div class="muted-empty">—</div>
            }
          </div>

          <div roWindowFooter class="btn-row pad">
            <span class="spacer"></span>
            <button
              type="button"
              roButton
              variant="primary"
              (click)="closeSocketOverlay.emit()"
            >
              {{ 'Hecho' | translate }}
            </button>
          </div>
        </ro-window>
      </div>
    }
  `,
  styles: `
    .browse-layout {
      display: grid;
      grid-template-columns: 2fr 1fr;
      gap: 10px;
      align-items: start;
    }

    .inv-box {
      padding: 10px;
      border-radius: 12px;
      background: #fff;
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
      background: var(--ro-blue-2);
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
      border-color: var(--quality-accent);
      outline: 1px solid var(--quality-light-ink);
      outline-offset: -1px;
    }

    .card-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(64px, 1fr));
      gap: 6px;
      max-height: 360px;
      overflow-y: auto;
    }

    .card-cell {
      position: relative;
      height: 82px;
      border-radius: 9px;
      border: 1px solid var(--ro-slot-border);
      background: #faf6fc;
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

    .exp-badge {
      position: absolute;
      left: 3px;
      top: 3px;
      font-size: 9px;
      font-weight: 900;
      line-height: 1.2;
      color: #fff;
      background: #6c46a8;
      padding: 1px 4px;
      border-radius: 5px;
    }

    .exp-badge.inline {
      position: static;
      display: inline-block;
      vertical-align: middle;
      margin-left: 4px;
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

    .sock-overlay {
      position: fixed;
      inset: 0;
      z-index: 50;
      display: flex;
      align-items: center;
      justify-content: center;
      background: rgba(36, 48, 79, 0.35);
    }

    .sock-window {
      width: min(520px, calc(100vw - 24px));
      max-height: calc(100vh - 40px);
    }

    .sock-gear-head {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 8px;
    }

    .sock-gear-head img {
      width: 28px;
      height: 28px;
      image-rendering: pixelated;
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
      background: #faf6fc;
      border: 1px dashed #b8a0c8;
      border-radius: 10px;
    }

    .sock.filled {
      border-style: solid;
      background: #fff;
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
      padding: 6px 8px;
      border-radius: 8px;
      border: 1px solid var(--ro-line);
      background: var(--ro-panel);
      cursor: pointer;
      font: inherit;
      font-size: var(--fs-xs);
      font-weight: 800;
    }

    .sock-cand:hover {
      border-color: var(--ro-blue-1);
      background: #edf3ff;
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
  /** 若非 null，開啟 #cp-sock 插卡覆蓋視窗針對該件裝備操作 */
  readonly socketTargetUid = input<string | null>(null);

  readonly openSocketForGear = output<string>();
  readonly closeSocketOverlay = output<void>();
  readonly socketCard = output<{
    readonly gearUid: string;
    readonly slotIndex: number;
    readonly cardId: number;
  }>();
  readonly unsocketCard = output<{
    readonly gearUid: string;
    readonly slotIndex: number;
  }>();

  readonly filterSlots = CARD_FILTER_SLOTS;
  readonly activeFilter = signal<CardFilterSlot>('all');
  readonly selectedCardId = signal<number | null>(null);
  readonly activeSocketIndex = signal<number>(0);

  readonly ownedCards = computed<readonly OwnedCardVm[]>(() => {
    const stock = this.stash().cards;
    const job = this.character().job;
    const filter = this.activeFilter();
    const expandedOn = this.expandedContent.enabled();
    const baseEntries: OwnedCardVm[] = listCardsByFilter(filter)
      .filter((card) => (stock[card.id] ?? 0) > 0)
      .map((card) => ({
        card,
        count: stock[card.id] ?? 0,
        score: scoreCard(card, job),
        imageUrl: this.cardImage(card.id),
        expanded: false,
        bonusTexts: collectCardBonusTexts(card),
        expandedExtraTexts: getOriginalCardExpandedStatusInflicts(card.id, expandedOn)
          .map((m) => m.text)
          .filter((t): t is string => Boolean(t)),
      }));
    const expandedEntries: OwnedCardVm[] = this.expandedCardsForFilter(filter).map((card) => ({
      card,
      count: stock[card.id] ?? 0,
      score: scoreCard(card, job),
      imageUrl: this.cardImage(card.id),
      expanded: true,
      bonusTexts: collectCardBonusTexts(card),
      expandedExtraTexts: [],
    }));
    return [...baseEntries, ...expandedEntries].sort(
      (a, b) => Number(b.count > 0) - Number(a.count > 0) || b.score - a.score || a.card.id - b.card.id,
    );
  });

  readonly filterCounts = computed(() => {
    const stock = this.stash().cards;
    return Object.fromEntries(CARD_FILTER_SLOTS.map((slot) => [
      slot.id,
      listCardsByFilter(slot.id).filter((card) => (stock[card.id] ?? 0) > 0).length +
        this.expandedCardsForFilter(slot.id).length,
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
      const maxSlots = getCardSlotCount(gear.itemId, gear.quality ?? 0);
      return maxSlots > 0 && canCardFitGearSlot(entry.card, def.slot);
    });
  });

  readonly socketGear = computed<GearInstance | null>(() => {
    const uid = this.socketTargetUid();
    if (!uid) return null;
    return this.stash().inventory.find((g) => g.uid === uid) ?? null;
  });

  readonly activeSocketCardId = computed<number | null>(() => {
    const gear = this.socketGear();
    if (!gear) return null;
    return this.socketSlotsOf(gear)[this.activeSocketIndex()] ?? null;
  });

  readonly socketableCardsForTarget = computed<readonly OwnedCardVm[]>(() => {
    const gear = this.socketGear();
    if (!gear) return [];
    const def = getEquipmentById(gear.itemId);
    if (!def) return [];
    const stock = this.stash().cards;
    const job = this.character().job;
    const candidates: readonly (CardDefinition | ExpandedCardDefinition)[] = [
      ...listCardsByFilter('all'),
      ...this.expandedCardsForFilter('all'),
    ];
    return candidates
      .filter((card) => (stock[card.id] ?? 0) > 0 && canCardFitGearSlot(card, def.slot))
      .map((card) => ({
        card,
        count: stock[card.id] ?? 0,
        score: scoreCard(card, job),
        imageUrl: this.cardImage(card.id),
        expanded: isExpandedCard(card.id),
        bonusTexts: collectCardBonusTexts(card),
        expandedExtraTexts: getOriginalCardExpandedStatusInflicts(
          card.id,
          this.expandedContent.enabled(),
        )
          .map((m) => m.text)
          .filter((t): t is string => Boolean(t)),
      }))
      .sort((a, b) => b.score - a.score);
  });

  filterLabelKey(slot: CardFilterSlot): string {
    return CARD_FILTER_KEYS_ES[slot];
  }

  gearDisplayName(gear: GearInstance): string {
    return formatItemDisplayName({
      itemId: gear.itemId,
      refine: gear.refine,
      affixes: gear.affixes as readonly GearAffix[] | undefined,
    }, (key) => this.i18n.translate(key), this.i18n.locale());
  }

  gearIconUrl(itemId: number): string | null {
    const manifest = this.manifestService.manifest();
    return manifest ? resolveManifestItemIconUrl(manifest, itemId) : null;
  }

  cardImage(cardId: number): string | null {
    if (isExpandedCard(cardId)) {
      return getCardArtworkPath(cardId);
    }
    const manifest = this.manifestService.manifest();
    if (!manifest) return null;
    const meta = manifest.cards[String(getCardArtworkId(cardId))];
    return meta ? resolveAssetUrl(getCardArtworkPath(cardId)) : null;
  }

  cardName(cardId: number): string {
    const def = getCardById(cardId) ?? getExpandedCardById(cardId);
    return this.i18n.itemName(def?.name ?? `#${cardId}`);
  }

  private expandedCardsForFilter(filter: CardFilterSlot): readonly ExpandedCardDefinition[] {
    if (!this.expandedContent.enabled()) return [];
    const all = listExpandedCards();
    return filter === 'all' ? all : all.filter((card) => card.compound === filter);
  }

  socketSlotsOf(gear: GearInstance): readonly (number | null)[] {
    const maxSlots = Math.max(gear.cards.length, getCardSlotCount(gear.itemId, gear.quality ?? 0));
    return Array.from({ length: maxSlots }, (_, idx) => gear.cards[idx] ?? null);
  }

  onSocketBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.closeSocketOverlay.emit();
    }
  }
}
