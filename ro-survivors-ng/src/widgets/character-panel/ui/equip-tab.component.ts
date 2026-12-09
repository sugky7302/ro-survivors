/**
 * 角色面板 — 裝備分頁（#cp-tab-equip）。
 * 對齊原作 main-B5fPZH1M.js 的 `z()` / `D()` / `R()`：
 * 左 5 格（頭頂、頭中、護甲、披肩、飾品）、右 5 格（頭下、武器、盾牌、鞋子、飾品）、
 * 中間只有紙娃娃；下方為「當前裝備（部位 · 已裝備）／比較／此欄位 (n)」。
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
import { getCardArtworkId } from '@entities/card';
import type { Character } from '@entities/character';
import type { WornCosmetics } from '@entities/cosmetics';
import {
  activeRuneWord,
  buildKeyedGearAffixLines,
  formatGearAffixLine,
  matchRuneWord,
  canEquipInSlot,
  computeRefinedBaseStats,
  formatKeyedGearName,
  getCardSlotCount,
  getEffectiveItemTier,
  getEquipmentById,
  getGearStatEffects,
  getRarityByIndex,
  EquipmentSlotId,
} from '@entities/item';
import {
  AssetManifestService,
  resolveManifestCardImageUrl,
  resolveManifestItemIconUrl,
} from '@shared/lib/assets';
import { localeKeySegment, TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { RoButtonDirective, RoQualityTooltipDirective, type QualityTooltipContent } from '@shared/ui';
import { CharacterPaperdollComponent } from '@features/manage-cosmetics';
import {
  canJobEquipItem,
  computeGearInstanceScore,
  findOtherHolderName,
} from '../model/character-panel.rules';
import { getSkill } from '@entities/skill';

/** 原作 z()：左欄與右欄的欄位順序。 */
const LEFT_SLOT_IDS: readonly EquipmentSlotId[] = [
  'head_top',
  'head_mid',
  'armor',
  'garment',
  'acc1',
];

const RIGHT_SLOT_IDS: readonly EquipmentSlotId[] = [
  'head_low',
  'weapon',
  'shield',
  'shoes',
  'acc2',
];

/** 裝備欄位的翻譯 key。 */
const SLOT_LABEL_KEYS: Readonly<Record<EquipmentSlotId, string>> = {
  [EquipmentSlotId.HeadTop]: 'equipment.slot.headTop',
  [EquipmentSlotId.HeadMid]: 'equipment.slot.headMid',
  [EquipmentSlotId.HeadLow]: 'equipment.slot.headLow',
  [EquipmentSlotId.Armor]: 'equipment.slot.armor',
  [EquipmentSlotId.Weapon]: 'equipment.slot.weapon',
  [EquipmentSlotId.Shield]: 'equipment.slot.shield',
  [EquipmentSlotId.Garment]: 'equipment.slot.garment',
  [EquipmentSlotId.Shoes]: 'equipment.slot.shoes',
  [EquipmentSlotId.Acc1]: 'equipment.slot.accessory',
  [EquipmentSlotId.Acc2]: 'equipment.slot.accessory',
};

/** 呈現裝備欄的品名與數值。空欄沒有裝備提示。 */
interface SlotCardVm {
  readonly id: EquipmentSlotId;
  readonly labelKey: string;
  readonly gear: GearInstance | null;
  readonly name: string;
  readonly iconUrl: string | null;
  readonly tooltip: QualityTooltipContent | null;
  readonly rarityCls: string;
  readonly score: number;
  readonly filledCards: number;
  readonly maxCards: number;
  readonly socketText: string;
}

/** 呈現可放入選取欄位的裝備、比較分數及詳細提示。 */
interface CandidateGearVm {
  readonly gear: GearInstance;
  readonly name: string;
  readonly iconUrl: string | null;
  readonly tooltip: QualityTooltipContent;
  readonly rarityCls: string;
  readonly score: number;
  readonly diff: number;
  readonly holder: string | null;
  readonly isEquippedHere: boolean;
}

interface CardSlotVm {
  readonly filled: boolean;
  readonly imageUrl: string | null;
}

/** 顯示已裝備欄與候選裝備，並從實際裝備資料提供比較與提示。 */
@Component({
  selector: 'ro-equip-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoButtonDirective, RoQualityTooltipDirective, TranslatePipe, CharacterPaperdollComponent],
  template: `
    <div class="equip-layout">
      <div class="equip-col">
        @for (slot of leftSlots(); track slot.id) {
          <button
            type="button"
            class="equip-slot"
            [class.sel]="selectedSlot() === slot.id"
            [attr.data-slot]="slot.id"
            [roQualityTooltip]="slot.tooltip"
            (click)="selectSlot(slot.id)"
            (contextmenu)="onSlotContextMenu($event, slot)"
          >
            <span class="ico">
              @if (slot.iconUrl) {
                <img [src]="slot.iconUrl" alt="" />
              }
            </span>
            <span class="slot-info">
              <span class="lbl">{{ slot.labelKey | translate }}</span>
              @if (slot.gear) {
                <span class="item-name" [class]="slot.rarityCls">{{ slot.name }}</span>
              } @else {
                <span class="item-empty">—</span>
              }
            </span>
            @if (slot.gear) {
              <span class="slot-side">
                @if (slot.socketText) {
                  <span class="cards">{{ slot.socketText }}</span>
                }
                <span class="slot-gs">{{ slot.score }}</span>
              </span>
            }
          </button>
        }
      </div>

      <div class="equip-center">
        <button class="avatar-turn" type="button" [attr.aria-label]="'equipment.panel.clickToRotate' | translate" (click)="rotateAvatar()">
          <ro-character-paperdoll [character]="character()" [inventory]="stash().inventory"
            [worn]="wornCosmetics()" [direction]="avatarDirection()" />
        </button>
        @if (equippedCardCount(); as count) {
          <button type="button" roButton size="small" data-testid="strip-equipped-cards"
            (click)="stripEquippedCards.emit(count)">
            {{ 'equipment.panel.removeAllCards' | translate }}
          </button>
        }
      </div>

      <div class="equip-col">
        @for (slot of rightSlots(); track slot.id) {
          <button
            type="button"
            class="equip-slot"
            [class.sel]="selectedSlot() === slot.id"
            [attr.data-slot]="slot.id"
            [roQualityTooltip]="slot.tooltip"
            (click)="selectSlot(slot.id)"
            (contextmenu)="onSlotContextMenu($event, slot)"
          >
            <span class="ico">
              @if (slot.iconUrl) {
                <img [src]="slot.iconUrl" alt="" />
              }
            </span>
            <span class="slot-info">
              <span class="lbl">{{ slot.labelKey | translate }}</span>
              @if (slot.gear) {
                <span class="item-name" [class]="slot.rarityCls">{{ slot.name }}</span>
              } @else {
                <span class="item-empty">—</span>
              }
            </span>
            @if (slot.gear) {
              <span class="slot-side">
                @if (slot.socketText) {
                  <span class="cards">{{ slot.socketText }}</span>
                }
                <span class="slot-gs">{{ slot.score }}</span>
              </span>
            }
          </button>
        }
      </div>
    </div>

    <div class="eq-work">
      <div class="inv-box">
        <div class="box-title">{{ selectedSlotLabelKey() | translate }} · {{ 'equipment.panel.equipped' | translate }}</div>
        @if (currentEquippedGear(); as eq) {
          <div class="eq-item">
            <img class="big" [src]="itemIcon(eq.itemId) ?? ''" alt="" />
            <div class="eq-info">
              <div class="eq-name">
                <b [class]="rarityClsOf(eq)">{{ displayName(eq) }}</b>
                <span class="gs">GS <b>{{ scoreOf(eq) }}</b></span>
              </div>
              <span class="muted">{{ metaText(eq) }}</span>
              <div class="base-stats">{{ baseStatsSummary(eq) }}</div>
              @if (runeWordFor(eq); as word) {
                <div data-equipped-rune-word>
                  <b class="quality-name" [attr.data-quality]="word.quality">{{ word.nameKey | translate }}</b>
                  · {{ (activeWordUid() === eq.uid ? 'equipment.rune.active' : 'equipment.rune.inactive') | translate }}
                </div>
              }
              @if (affixLines(eq); as lines) {
                @if (lines.length) {
                  <small class="muted">{{ 'equipment.affix.markerLegend' | translate }}</small>
                  <ul class="bon-list" role="list">
                    @for (line of lines; track $index) {
                      <li [class.accent]="line.source === 'fixed' || line.source === 'rune-word'">{{ affixLineText(line) }}</li>
                    }
                  </ul>
                }
              }
              @if (cardSlots(eq); as slots) {
                <button class="card-slots click" type="button" [attr.aria-label]="'equipment.panel.addCards' | translate" (click)="openSocketCards.emit(eq.uid)">
                  @for (slot of slots; track $index) {
                    @if (slot.filled) {
                      <span class="card-slot filled">
                        @if (slot.imageUrl) {
                          <img [src]="slot.imageUrl" alt="" />
                        } @else {
                          ◆
                        }
                      </span>
                    } @else {
                      <span class="card-slot">◇</span>
                    }
                  }
                </button>
              }
              <div class="gear-actions">
                @if (maxCardSlots(eq) > 0) {
                  <button type="button" roButton size="small" variant="primary" (click)="openSocketCards.emit(eq.uid)">
                    {{ 'equipment.panel.addCards' | translate }}
                  </button>
                }
                @if (filledCardCount(eq) > 0) {
                  <button type="button" roButton size="small" (click)="stripEquippedCards.emit(filledCardCount(eq))">
                    {{ 'card.socket.remove' | translate }}
                  </button>
                }
                <button type="button" roButton size="small" (click)="unequipSlot.emit(selectedSlot())">
                  {{ 'equipment.actions.unequip' | translate }}
                </button>
              </div>
            </div>
          </div>
        } @else {
          <div class="empty-note">{{ 'equipment.panel.nothingEquippedInThisSlot' | translate }}</div>
        }
      </div>

      <div class="inv-box">
        <div class="box-title">{{ 'equipment.panel.comparison' | translate }}</div>
        @if (comparedCandidate(); as cand) {
          <div class="cmp-head">
            {{ 'equipment.panel.ifYouSwitchTo' | translate }}
            <b [class]="cand.rarityCls">{{ cand.name }}</b>
            <span class="diff-pill" [class.pos]="cand.diff > 0" [class.neg]="cand.diff < 0">
              {{ cand.diff > 0 ? '+' : '' }}{{ cand.diff }}
            </span>
          </div>
          <div class="base-stats">{{ baseStatsSummary(cand.gear) }}</div>
          @if (comparisonDelta(); as delta) {
            @if (delta.gain.length === 0 && delta.lose.length === 0) {
              <div class="muted">{{ 'equipment.panel.noStatChanges' | translate }}</div>
            } @else {
              @if (delta.gain.length > 0) {
                <div class="cmp-sec up">
                  <b>{{ 'equipment.panel.youGain' | translate }}</b>
                  <ul>
                    @for (line of delta.gain; track $index) {
                      <li><i>▲</i> {{ line }}</li>
                    }
                  </ul>
                </div>
              }
              @if (delta.lose.length > 0) {
                <div class="cmp-sec down">
                  <b>{{ 'equipment.panel.youLose' | translate }}</b>
                  <ul>
                    @for (line of delta.lose; track $index) {
                      <li><i>▼</i> {{ line }}</li>
                    }
                  </ul>
                </div>
              }
            }
          }
        } @else {
          <div class="cmp-hint">
            {{ 'equipment.panel.comparisonHint' | translate }}
          </div>
        }
      </div>

      <div class="inv-box">
        <div class="box-title">{{ 'equipment.panel.forThisSlot' | translate }} ({{ candidates().length }})</div>
        <div class="cand-list">
          @for (cand of candidates(); track cand.gear.uid) {
            <div
              class="cand"
              [class]="'q' + (cand.gear.quality ?? 0)"
              [class.sel]="hoveredCandidateUid() === cand.gear.uid"
              [class.worn]="!!cand.holder"
              [roQualityTooltip]="cand.tooltip"
              (mouseenter)="hoveredCandidateUid.set(cand.gear.uid)"
              (focus)="hoveredCandidateUid.set(cand.gear.uid)"
              data-ui-click tabindex="0"
              (click)="onCandidateClick(cand)"
              (keydown.enter)="activateCandidateFromKey($event)"
              (keydown.space)="activateCandidateFromKey($event)"
            >
              <div class="ico">
                @if (cand.iconUrl) {
                  <img [src]="cand.iconUrl" alt="" />
                }
              </div>
              <div class="cand-info">
                <b [class]="cand.rarityCls">{{ cand.name }}</b>
                <small>{{ cand.holder ? ('equipment.panel.wornBy' | translate: { who: cand.holder }) : (selectedSlotLabelKey() | translate) }}</small>
              </div>
              <div class="cand-side">
                <span class="gs">GS <b>{{ cand.score }}</b>
                  @if (cand.diff !== 0) {
                    <i [class]="cand.diff > 0 ? 'up' : 'down'">{{ cand.diff > 0 ? '▲' : '▼' }}{{ cand.diff > 0 ? cand.diff : -cand.diff }}</i>
                  }
                </span>
                @if (!cand.holder) {
                  <button type="button" roButton size="small" class="cand-eq" (click)="onEquipCandidate(cand)">
                    {{ 'equipment.actions.equip' | translate }}
                  </button>
                }
              </div>
            </div>
          } @empty {
            <div class="empty-note">{{ 'equipment.panel.emptyCandidates' | translate }}</div>
          }
        </div>
      </div>
    </div>
  `,
  styles: `
    .equip-layout {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
      align-items: stretch;
      margin-bottom: 10px;
    }

    .equip-col {
      display: flex;
      flex-direction: column;
      gap: 5px;
    }

    .equip-slot {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 42px;
      padding: 4px 8px 4px 5px;
      cursor: pointer;
      background: #fff;
      border: 1px solid var(--ro-line);
      border-radius: 10px;
      text-align: left;
      font: inherit;
      color: var(--ro-text);
      transition: border-color 0.12s, box-shadow 0.12s;
    }

    .equip-slot:hover,
    .equip-slot.sel {
      border-color: var(--ro-blue-1);
      box-shadow: 0 0 0 2px rgba(111, 143, 216, 0.25);
    }

    .equip-slot.sel {
      background: #f1f5ff;
    }

    .equip-slot .ico {
      width: 32px;
      height: 32px;
      flex: none;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--ro-slot);
      border: 1px solid var(--ro-slot-border);
      border-radius: 8px;
    }

    .equip-slot .ico img {
      width: 24px;
      height: 24px;
      image-rendering: pixelated;
    }

    .equip-slot .ico:empty {
      background: var(--ro-panel-2);
      border: 1px dashed #b8c2dc;
    }

    .slot-info {
      display: flex;
      flex-direction: column;
      min-width: 0;
      flex: 1;
    }

    .lbl {
      font-size: var(--fs-xs);
      color: var(--ro-muted);
      line-height: 1.1;
    }

    .item-name {
      font-size: var(--fs-sm);
      font-weight: 800;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .item-empty {
      font-size: var(--fs-xs);
      color: var(--ro-muted);
    }

    .slot-side {
      margin-left: auto;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 1px;
      flex: none;
    }

    .equip-slot .cards {
      color: #b04ab0;
      font-size: var(--fs-sm);
      white-space: nowrap;
    }

    .slot-gs {
      font-size: var(--fs-xs);
      font-weight: 900;
      color: var(--ro-blue-2);
      padding: 1px 6px;
      border-radius: 8px;
      background: var(--ro-panel-2);
    }

    .slot-gs::before {
      content: 'GS ';
      font-weight: 700;
      color: var(--ro-muted);
    }

    .equip-center {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 10px;
      border-radius: 12px;
      background: linear-gradient(180deg, #eef3fc, #dfe8f8);
      border: 1px solid var(--ro-line);
    }

    .avatar-turn { border: 0; background: transparent; padding: 0; max-width: 100%; }

    .eq-work {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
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
      font-weight: 900;
      color: var(--ro-blue-3);
      font-size: var(--fs-sm);
      border-bottom: 1px solid var(--ro-line);
      padding-bottom: 4px;
    }

    .eq-item {
      display: flex;
      gap: 10px;
      align-items: flex-start;
    }

    .eq-item .big {
      width: 40px;
      height: 40px;
      padding: 6px;
      box-sizing: content-box;
      image-rendering: pixelated;
      flex: none;
      background: var(--ro-slot);
      border: 1px solid var(--ro-slot-border);
      border-radius: 12px;
    }

    .eq-info {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 5px;
      font-size: var(--fs-sm);
    }

    .eq-name {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 8px;
    }

    .eq-name b {
      font-weight: 900;
    }

    .gs {
      display: inline-flex;
      align-items: baseline;
      gap: 4px;
      padding: 0 7px;
      border-radius: 8px;
      font-size: var(--fs-xs);
      font-weight: 700;
      color: var(--ro-muted);
      background: var(--ro-panel-2);
      border: 1px solid var(--ro-line);
      white-space: nowrap;
    }

    .gs i.up { color: var(--ro-green); font-style: normal; font-weight: 900; }
    .gs i.down { color: var(--ro-red); font-style: normal; font-weight: 900; }

    .muted {
      color: var(--ro-muted);
      font-size: var(--fs-xs);
    }

    .bon-list {
      list-style: none;
      margin: 0;
      padding: 0;
      font-size: var(--fs-xs);
      color: var(--ro-muted);
    }

    .bon-list li.accent {
      color: var(--ro-blue-3);
      font-weight: 800;
    }

    .base-stats {
      margin-top: 2px;
      font-weight: 800;
      color: #2f5fbf;
      font-size: var(--fs-xs);
    }

    .card-slots {
      display: flex;
      gap: 4px;
    }

    .card-slots.click { cursor: pointer; padding: 0; border: 0; background: none; font: inherit; }

    .card-slot {
      width: 22px;
      height: 22px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: 1px dashed #b8c2dc;
      border-radius: 5px;
      background: var(--ro-panel-2);
      color: var(--ro-muted);
      font-size: 13px;
    }

    .card-slot.filled {
      border-style: solid;
      background: #fff;
    }

    .card-slot img {
      width: 20px;
      height: 20px;
      image-rendering: pixelated;
    }

    .gear-actions {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }

    .cmp-head {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
      font-size: var(--fs-sm);
    }

    .cmp-hint {
      color: var(--ro-muted);
      font-size: var(--fs-sm);
    }

    .diff-pill {
      font-size: var(--fs-xs);
      font-weight: 900;
      padding: 1px 7px;
      border-radius: 999px;
      background: var(--ro-panel-2);
    }

    .diff-pill.pos { color: var(--ro-green); }
    .diff-pill.neg { color: var(--ro-red); }

    .cand-list {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 260px;
      overflow-y: auto;
    }

    .cand {
      display: grid;
      grid-template-columns: 34px 1fr auto;
      align-items: center;
      gap: 8px;
      padding: 4px 6px 4px 4px;
      cursor: pointer;
      background: #fff;
      border: 1px solid var(--ro-line);
      border-left-width: 3px;
      border-radius: 10px;
      text-align: left;
    }

    .cand:hover,
    .cand.sel {
      border-color: var(--ro-blue-1);
      box-shadow: 0 0 0 2px #6f8fd840;
    }

    .cand.sel { background: #f1f5ff; }
    .cand.worn { opacity: 0.55; cursor: default; }

    .cand:is(.q0, .q1, .q2, .q3, .q4, .q5) { border-left-color: var(--quality-border); }

    .cand .ico {
      width: 32px;
      height: 32px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--ro-slot);
      border: 1px solid var(--ro-slot-border);
      border-radius: 8px;
    }

    .cand .ico img {
      width: 24px;
      height: 24px;
      image-rendering: pixelated;
    }

    .cand-info {
      min-width: 0;
    }

    .cand-info b,
    .cand-info small {
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .cand-info b {
      font-weight: 800;
      font-size: var(--fs-sm);
    }

    .cand-info small {
      color: var(--ro-muted);
      font-size: var(--fs-xs);
    }

    .cand-side {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 3px;
    }

    .empty-note {
      color: #9ba6c2;
      font-size: var(--fs-sm);
      padding: 4px;
    }

    :is(.r0, .r1, .r2, .r3, .r4, .r5) { color: var(--quality-light-ink); }

    @media (max-width: 700px) {
      .equip-layout {
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        gap: 6px;
      }
      .equip-center {
        width: auto;
        grid-column: 1 / -1;
        order: -1;
        height: 180px;
      }
      .eq-work {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class EquipTabComponent {
  private readonly manifestService = inject(AssetManifestService);
  private readonly i18n = inject(TranslateService);

  readonly character = input.required<Character>();
  readonly wornCosmetics = input<WornCosmetics>({});
  readonly stash = input.required<AccountStash>();
  readonly otherCharacters = input<
    readonly {
      readonly id: string;
      readonly name: string;
      readonly equipped: Readonly<Record<string, string>>;
    }[]
  >([]);

  readonly equipItem = output<{ readonly uid: string; readonly slotId: EquipmentSlotId }>();
  readonly unequipSlot = output<EquipmentSlotId>();
  readonly stripAll = output<void>();
  readonly stripEquippedCards = output<number>();
  readonly readGear = output<string>();
  readonly openSocketCards = output<string>();

  readonly selectedSlot = signal<EquipmentSlotId>('weapon');
  readonly hoveredCandidateUid = signal<string | null>(null);

  readonly avatarDirection = signal(0);

  rotateAvatar(): void {
    this.avatarDirection.update((direction) => (direction + 1) % 8);
  }

  readonly equippedCardCount = computed(() => {
    const equipped = new Set(Object.values(this.character().equipped));
    return this.stash().inventory.reduce((count, gear) =>
      count + (equipped.has(gear.uid) ? gear.cards.filter(Boolean).length : 0), 0);
  });
  readonly selectedSlotLabelKey = computed(() => SLOT_LABEL_KEYS[this.selectedSlot()]);

  /** 由配裝與倉庫解析欄位的畫面資料。已裝備的提示使用該欄位。 */
  private buildSlotVm(slotId: EquipmentSlotId): SlotCardVm {
    const char = this.character();
    const uid = char.equipped[slotId];
    const gear = uid ? (this.stash().inventory.find((g) => g.uid === uid) ?? null) : null;
    const manifest = this.manifestService.manifest();
    if (!gear) {
      return {
        id: slotId,
        labelKey: SLOT_LABEL_KEYS[slotId],
        gear: null,
        name: '',
        iconUrl: null,
        tooltip: null,
        rarityCls: 'r0',
        score: 0,
        filledCards: 0,
        maxCards: 0,
        socketText: '',
      };
    }
    const filledCards = gear.cards.filter((c) => c !== null).length;
    const maxCards = getCardSlotCount(gear.itemId, gear.quality ?? 0, gear);
    const name = this.displayName(gear);
    const iconUrl = manifest ? resolveManifestItemIconUrl(manifest, gear.itemId) : null;
    return {
      id: slotId,
      labelKey: SLOT_LABEL_KEYS[slotId],
      gear,
      name,
      iconUrl,
      tooltip: this.buildGearTooltip(gear, slotId, name, iconUrl),
      rarityCls: getRarityByIndex(gear.quality ?? 0).cls,
      score: computeGearInstanceScore(gear, char.job),
      filledCards,
      maxCards,
      socketText: maxCards > 0 ? '◆'.repeat(filledCards) + '◇'.repeat(maxCards - filledCards) : '',
    };
  }

  readonly leftSlots = computed(() => LEFT_SLOT_IDS.map((id) => this.buildSlotVm(id)));
  readonly rightSlots = computed(() => RIGHT_SLOT_IDS.map((id) => this.buildSlotVm(id)));

  readonly currentEquippedGear = computed<GearInstance | null>(() => {
    const uid = this.character().equipped[this.selectedSlot()];
    if (!uid) return null;
    return this.stash().inventory.find((g) => g.uid === uid) ?? null;
  });

  readonly candidates = computed<readonly CandidateGearVm[]>(() => {
    const char = this.character();
    const slotId = this.selectedSlot();
    const current = this.currentEquippedGear();
    const currentScore = current ? computeGearInstanceScore(current, char.job) : 0;
    const manifest = this.manifestService.manifest();
    const others = this.otherCharacters();
    const equippedSet = new Set(Object.values(char.equipped));

    return this.stash()
      .inventory.filter((gear) => {
        if (gear.owner && gear.owner !== char.id) return false;
        if (equippedSet.has(gear.uid)) return false;
        const def = getEquipmentById(gear.itemId);
        return canEquipInSlot(def, slotId) && canJobEquipItem(char.job, gear.itemId);
      })
      .map((gear) => {
        const score = computeGearInstanceScore(gear, char.job);
        const name = this.displayName(gear);
        const iconUrl = manifest ? resolveManifestItemIconUrl(manifest, gear.itemId) : null;
        return {
          gear,
          name,
          iconUrl,
          tooltip: this.buildGearTooltip(gear, slotId, name, iconUrl),
          rarityCls: getRarityByIndex(gear.quality ?? 0).cls,
          score,
          diff: score - currentScore,
          holder: findOtherHolderName(gear.uid, char.id, others),
          isEquippedHere: current?.uid === gear.uid,
        };
      })
      .sort((a, b) => b.score - a.score);
  });

  readonly comparedCandidate = computed<CandidateGearVm | null>(() => {
    const list = this.candidates();
    const hover = this.hoveredCandidateUid();
    if (hover) {
      const found = list.find((c) => c.gear.uid === hover);
      if (found) return found;
    }
    return null;
  });

  /** 對齊原作 `B7` / `T`：比對目前穿戴與候選裝備的基礎攻防及詞條差值，產出 Ganas（▲）／Pierdes（▼）。 */
  readonly comparisonDelta = computed<{ readonly gain: readonly string[]; readonly lose: readonly string[] } | null>(() => {
    const cand = this.comparedCandidate();
    if (!cand) return null;
    const cur = this.currentEquippedGear();
    const toMap = (gear: GearInstance | null): Map<string, number> => {
      const map = new Map<string, number>();
      if (!gear) return map;
      const base = computeRefinedBaseStats(gear);
      if (base.atk) map.set('ATK', base.atk);
      if (base.matk) map.set('MATK', base.matk);
      if (base.def) map.set('DEF', base.def);
      const effects = getGearStatEffects(gear);
      for (const [k, v] of Object.entries(effects)) {
        if (typeof v === 'number' && Number.isFinite(v) && v !== 0) {
          map.set(k, (map.get(k) ?? 0) + v);
        }
      }
      return map;
    };
    const formatDelta = (key: string, absVal: number): string => {
      const pctKeys = new Set([
        'crit', 'critDmg', 'area', 'dmg', 'damage', 'speed', 'flee', 'dr',
        'pierce', 'double', 'exp', 'zeny', 'discovery', 'hpPct', 'haste', 'castHaste',
      ]);
      const label = key.toUpperCase() === key ? key : this.i18n.t(`attribute.gearDelta.${key}`);
      if (pctKeys.has(key)) {
        const pct = Math.round(absVal * 100);
        return `+${pct}% ${label}`;
      }
      const rounded = Math.round(absVal);
      return `+${rounded} ${label}`;
    };
    const curMap = toMap(cur);
    const nextMap = toMap(cand.gear);
    const keys = new Set([...curMap.keys(), ...nextMap.keys()]);
    const gain: string[] = [];
    const lose: string[] = [];
    for (const key of keys) {
      const diff = (nextMap.get(key) ?? 0) - (curMap.get(key) ?? 0);
      if (Math.abs(diff) < 1e-6) continue;
      if (diff > 0) gain.push(formatDelta(key, diff));
      else lose.push(formatDelta(key, -diff));
    }
    return { gain, lose };
  });

  selectSlot(slotId: EquipmentSlotId): void {
    this.selectedSlot.set(slotId);
    this.hoveredCandidateUid.set(null);
  }

  onSlotContextMenu(event: MouseEvent, slot: SlotCardVm): void {
    event.preventDefault();
    if (slot.gear) {
      this.unequipSlot.emit(slot.id);
    }
  }

  /** 從裝備列的鍵盤焦點觸發檢視。列內按鈕有各自的操作。 */
  activateCandidateFromKey(event: Event): void {
    if (event.target !== event.currentTarget) return;
    event.preventDefault();
    (event.currentTarget as HTMLElement).click();
  }

  onCandidateClick(cand: CandidateGearVm): void {
    this.hoveredCandidateUid.set(cand.gear.uid);
    if (cand.isEquippedHere) {
      this.readGear.emit(cand.gear.uid);
    }
  }

  onEquipCandidate(cand: CandidateGearVm): void {
    if (!cand.holder && !cand.isEquippedHere) {
      this.equipItem.emit({ uid: cand.gear.uid, slotId: this.selectedSlot() });
    }
  }

  itemIcon(itemId: number): string | null {
    const manifest = this.manifestService.manifest();
    return manifest ? resolveManifestItemIconUrl(manifest, itemId) : null;
  }

  displayName(gear: GearInstance): string {
    return formatKeyedGearName(gear, (key) => this.i18n.t(key), this.i18n.locale());
  }

  rarityClsOf(gear: GearInstance): string {
    return getRarityByIndex(gear.quality ?? 0).cls;
  }

  scoreOf(gear: GearInstance): number {
    return computeGearInstanceScore(gear, this.character().job);
  }

  filledCardCount(gear: GearInstance): number {
    return gear.cards.filter((c) => c !== null).length;
  }

  maxCardSlots(gear: GearInstance): number {
    return getCardSlotCount(gear.itemId, gear.quality ?? 0, gear);
  }

  /** 格式化裝備品質、階級及欄位。比較區預設使用目前選取的欄位。 */
  metaText(gear: GearInstance, slotId = this.selectedSlot()): string {
    const def = getEquipmentById(gear.itemId);
    const quality = this.i18n.t(getRarityByIndex(gear.quality ?? 0).name);
    const tier = def?.starter ? '' : `Tier ${getEffectiveItemTier(gear)} · `;
    const slot = this.i18n.translate(SLOT_LABEL_KEYS[slotId]);
    const rare = def?.rare ? ` · ${this.i18n.translate('equipment.panel.rare')}` : '';
    const starter = def?.starter ? ` · ${this.i18n.translate('equipment.panel.starterGear')}` : '';
    return `${quality} · ${tier}${slot}${rare}${starter}`;
  }

  /** 組成共用提示需要的資料，沿用比較區的精煉數值及詞條格式。 */
  private buildGearTooltip(
    gear: GearInstance,
    slotId: EquipmentSlotId,
    title: string,
    iconUrl: string | null,
  ): QualityTooltipContent {
    return {
      title,
      quality: getRarityByIndex(gear.quality ?? 0).index,
      body: {
        subtitle: this.metaText(gear, slotId),
        icon: iconUrl ?? undefined,
        lines: [
          this.baseStatsSummary(gear),
          ...this.affixLines(gear)
            .filter(({ text }) => text)
            .map(formatGearAffixLine),
        ],
      },
    };
  }

  baseStatsSummary(gear: GearInstance): string {
    const s = computeRefinedBaseStats(gear);
    const parts: string[] = [];
    if (s.atk > 0) parts.push(`+${s.atk} ATK`);
    if (s.matk > 0) parts.push(`+${s.matk} MATK`);
    if (s.def > 0) parts.push(`DEF ${Math.round(s.def)}`);
    return parts.join(' · ') || '—';
  }

  /** 找到目前裝備按孔序組成的配方。 */
  runeWordFor(gear: GearInstance) {
    return matchRuneWord(gear);
  }

  /** 依目前配裝顯示出戰時採用的唯一配方。 */
  readonly activeWordUid = computed(() => {
    const character = this.character();
    return activeRuneWord(character.equipped, this.stash().inventory, character.runeWordChoice)?.uid;
  });

  /** 整理固定屬性、隨機屬性與實例已鑲嵌的符文效果。 */
  affixLines(gear: GearInstance) {
    return buildKeyedGearAffixLines(gear, (key, args) => this.i18n.t(key, args),
      (id) => getSkill(id) ? `skill.${localeKeySegment(id)}.name` : id);
  }

  /** 在裝備明細沿用裝備提示的屬性標記。 */
  readonly affixLineText = formatGearAffixLine;

  cardSlots(gear: GearInstance): CardSlotVm[] {
    const manifest = this.manifestService.manifest();
    return gear.cards.map((cardId) => {
      if (cardId === null) return { filled: false, imageUrl: null };
      const artworkId = getCardArtworkId(cardId);
      const imageUrl = manifest ? (resolveManifestCardImageUrl(manifest, artworkId) ?? null) : null;
      return { filled: true, imageUrl };
    });
  }
}
