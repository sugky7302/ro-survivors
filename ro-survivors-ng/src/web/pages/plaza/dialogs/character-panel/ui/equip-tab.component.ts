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
  type TemplateRef,
} from '@angular/core';
import { ItemPagesComponent, itemPages } from './item-pages.component';
import { NgTemplateOutlet } from '@angular/common';
import type { AccountStash, GearInstance, WornCosmetics } from '@game/inventory';
import type { Character } from '@game/characters';
import {
  activeRuneWord, matchRuneWord, canEquipInSlot, computeRefinedBaseStats, getCardSlotCount,
  getEquipmentById, getGearStatEffects, canJobEquipItem, findOtherHolderName, canManageGearSockets,
} from '@game/equipment';
import {
  buildKeyedGearAffixLines, formatGearAffixLine, formatGearStatEffect, formatKeyedGearName,
  gearBaseStatsSummary, gearMetaText, gearSlotId, GEAR_SLOT_LABEL_KEYS,
} from '@web/ui/item';
import { getRarityByIndex } from '@web/shared/rarity';
import { EquipmentSlotId } from '@game/items';
import { AssetManifestService } from '@web/adapters/assets';
import { localeKeySegment, TranslatePipe, TranslateService } from '@web/adapters/locale';
import {
  RoGearIconComponent, DetailFooterComponent, RoButtonDirective, RoQualityTooltipDirective,
  type QualityTooltipContent,
} from '@web/ui/controls';
import { CharacterPaperdollComponent } from '@web/ui/manage-cosmetics';
import { buildGearDetailFooter, buildGearTooltip, computeGearInstanceScore } from '@web/ui/inspect-gear';
import { getSkill } from '@game/skills';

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
/** 欄位顯示名稱沿用裝備提示的共用對照表。 */
const SLOT_LABEL_KEYS = GEAR_SLOT_LABEL_KEYS;

/** 呈現裝備欄的品名與數值。空欄沒有裝備提示。 */
interface SlotCardVm {
  readonly id: EquipmentSlotId;
  readonly labelKey: string;
  readonly gear: GearInstance | null;
  readonly name: string;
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
  readonly tooltip: QualityTooltipContent;
  readonly rarityCls: string;
  readonly score: number;
  readonly diff: number;
  readonly holder: string | null;
  readonly isEquippedHere: boolean;
}

/** 顯示已裝備欄與候選裝備，並從實際裝備資料提供比較與提示。 */
@Component({
  selector: 'ro-equip-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ItemPagesComponent, RoGearIconComponent, NgTemplateOutlet, RoButtonDirective, RoQualityTooltipDirective, TranslatePipe, CharacterPaperdollComponent, DetailFooterComponent],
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
            @if (slot.gear; as gear) {
              <ro-gear-icon class="slot-icon" [itemId]="gear.itemId" [quality]="gear.quality" />
            } @else {
              <span class="empty-slot-icon" aria-hidden="true"></span>
            }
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
            @if (slot.gear; as gear) {
              <ro-gear-icon class="slot-icon" [itemId]="gear.itemId" [quality]="gear.quality" />
            } @else {
              <span class="empty-slot-icon" aria-hidden="true"></span>
            }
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

    <div class="eq-work" [class.sockets-open]="!!socketPanel()">
      <div class="inv-box">
        @if (!socketPanel()) {
          <div class="box-title">{{ selectedSlotLabelKey() | translate }} · {{ 'equipment.panel.equipped' | translate }}</div>
        }
        @if (socketPanel(); as panel) {
          <ng-container [ngTemplateOutlet]="panel" />
        } @else if (currentEquippedGear(); as eq) {
          <div class="eq-item">
            <ro-gear-icon class="equipped-icon" [itemId]="eq.itemId" [quality]="eq.quality" size="large" />
            <div class="eq-info">
              <div class="eq-name">
                <b [class]="rarityClsOf(eq)">{{ displayName(eq) }}</b>
              </div>
              <span class="muted">{{ metaText(eq) }}</span>
              @if (baseStatsSummary(eq); as stats) {
                <div class="base-stats">{{ stats }}</div>
              }
              @if (runeWordFor(eq); as word) {
                <div data-equipped-rune-word>
                  <b class="quality-name" [attr.data-quality]="word.quality">{{ word.nameKey | translate }}</b>
                  · {{ (activeWordUid() === eq.uid ? 'equipment.rune.active' : 'equipment.rune.inactive') | translate }}
                </div>
              }
              @if (affixLines(eq); as lines) {
                @if (lines.length) {
                  <ul class="bon-list" role="list">
                    @for (line of lines; track $index) {
                      <li [class.accent]="line.source === 'fixed' || line.source === 'rune-word'">{{ affixLineText(line) }}</li>
                    }
                  </ul>
                }
              }
              <ro-detail-footer [details]="gearDetail(eq)">
                <div class="gear-actions">
                  @if (eq.forge === undefined && maxCardSlots(eq) > 0) {
                    <button type="button" roButton size="small" variant="primary" [attr.data-open-card-socket]="eq.uid" (click)="openSocketCards.emit(eq.uid)">
                      {{ 'equipment.panel.addCards' | translate }}
                    </button>
                  }
                  @if (eq.forge === undefined && filledCardCount(eq) > 0) {
                    <button type="button" roButton size="small" (click)="stripEquippedCards.emit(filledCardCount(eq))">
                      {{ 'card.socket.remove' | translate }}
                    </button>
                  }
                  @if (canEditSockets(eq)) {
                    <button type="button" roButton size="small" variant="primary" [attr.data-open-gear-socket]="eq.uid"
                      (click)="openGearSockets.emit(eq.uid)">
                      {{ 'npc.jeweler.socket' | translate }}
                    </button>
                  }
                  <button type="button" roButton size="small" (click)="unequipSlot.emit(selectedSlot())">
                    {{ 'equipment.actions.unequip' | translate }}
                  </button>
                </div>
              </ro-detail-footer>
            </div>
          </div>
        } @else {
          <div class="empty-note">{{ 'equipment.panel.nothingEquippedInThisSlot' | translate }}</div>
        }
      </div>

      @if (!socketPanel()) {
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
            <ro-detail-footer [details]="cand.tooltip.body?.detailFooter" />
          } @else {
            <div class="cmp-hint">
              {{ 'equipment.panel.comparisonHint' | translate }}
            </div>
          }
        </div>
      }

      <div class="inv-box">
        <div class="box-title">{{ 'equipment.panel.forThisSlot' | translate }} ({{ candidates().length }})</div>
        <ro-item-pages [index]="pager.index()" [count]="pager.pages()"
          (pageChange)="pager.index.set($event); hoveredCandidateUid.set(null); grid.scrollTop = 0" />
        <div class="cand-list" #grid>
          @for (cand of visibleCandidates(); track cand.gear.uid) {
            <div
              class="cand" [attr.data-uid]="cand.gear.uid"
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
              <ro-gear-icon class="slot-icon" [itemId]="cand.gear.itemId" [quality]="cand.gear.quality" />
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
                @if (cand.gear.uid !== currentEquippedGear()?.uid && canEditSockets(cand.gear)) {
                  <button type="button" roButton size="small" [attr.data-open-gear-socket]="cand.gear.uid"
                    (click)="openGearSockets.emit(cand.gear.uid)">
                    {{ 'npc.jeweler.socket' | translate }}
                  </button>
                }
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
      background: var(--ro-surface);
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
      background: light-dark(#f1f5ff, var(--ro-surface));
    }

    .slot-icon { --gear-icon-size: 32px; }

    .empty-slot-icon {
      box-sizing: border-box;
      width: 32px;
      height: 32px;
      flex: none;
      background: var(--ro-panel-2);
      border: 1px dashed light-dark(#b8c2dc, var(--ro-border));
      border-radius: 8px;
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
      color: light-dark(#b04ab0, #debbf7);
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
      background: linear-gradient(180deg, light-dark(#eef3fc, var(--ro-surface)), light-dark(#dfe8f8, var(--ro-panel-2)));
      border: 1px solid var(--ro-line);
    }

    .avatar-turn { border: 0; background: transparent; padding: 0; max-width: 100%; }

    .eq-work {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
      align-items: start;
    }

    @media (min-width: 701px) {
      .eq-work.sockets-open > .inv-box:first-child { grid-column: span 2; }
    }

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

    .equipped-icon { --gear-icon-size: 54px; }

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
      color: var(--ro-chip-ink);
      background: var(--ro-chip-face);
      border: 1px solid var(--ro-chip-border);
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
      color: light-dark(#2f5fbf, var(--ro-blue-3));
      font-size: var(--fs-xs);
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
      background: var(--ro-surface);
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

    .cand.sel { background: light-dark(#f1f5ff, var(--ro-surface)); }
    .cand.worn { opacity: 0.55; cursor: default; }

    .cand:is(.q0, .q1, .q2, .q3, .q4, .q5) { border-left-color: var(--quality-border); }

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
  /** 插卡時原地取代已穿戴詳情。 */
  readonly socketPanel = input<TemplateRef<unknown> | null>(null);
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
  readonly openGearSockets = output<string>();
  readonly selectedSlotChanged = output<void>();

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
    if (!gear) {
      return {
        id: slotId,
        labelKey: SLOT_LABEL_KEYS[slotId],
        gear: null,
        name: '',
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
    return {
      id: slotId,
      labelKey: SLOT_LABEL_KEYS[slotId],
      gear,
      name,
      tooltip: this.gearTooltip(gear, slotId),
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

  readonly candidates = computed(() => {
    const char = this.character();
    const slotId = this.selectedSlot();
    const equippedSet = new Set(Object.values(char.equipped));

    return this.stash()
      .inventory.filter((gear) => {
        if (gear.owner && gear.owner !== char.id) return false;
        if (equippedSet.has(gear.uid)) return false;
        const def = getEquipmentById(gear.itemId);
        const job = char.promotion ?? char.job;
        return canEquipInSlot(def, slotId, job) && canJobEquipItem(job, gear.itemId);
      })
      .map(gear => ({ gear, score: computeGearInstanceScore(gear, char.job) }))
      .sort((a, b) => b.score - a.score);
  });

  readonly pager = itemPages(24, () => this.candidates().length, () => this.character().id + '/' + this.selectedSlot());
  /** 只替目前頁面建立屬性提示，避免替倉庫內每件裝備重算比較文字。 */
  readonly visibleCandidates = computed<readonly CandidateGearVm[]>(() => {
    const first = this.pager.offset();
    const current = this.currentEquippedGear();
    const char = this.character();
    const currentScore = current ? computeGearInstanceScore(current, char.job) : 0;
    return this.candidates().slice(first, first + this.pager.size).map(({ gear, score }) => ({
      gear, score, name: this.displayName(gear), tooltip: this.gearTooltip(gear, this.selectedSlot()),
      rarityCls: getRarityByIndex(gear.quality ?? 0).cls, diff: score - currentScore,
      holder: findOtherHolderName(gear.uid, char.id, this.otherCharacters()), isEquippedHere: false,
    }));
  });

  readonly comparedCandidate = computed<CandidateGearVm | null>(() => {
    const list = this.visibleCandidates();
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
    /** 逐項加總相同屬性，保留完整精度直到比較結果顯示。 */
    const toMap = (gear: GearInstance | null): Map<string, number> => {
      const map = new Map<string, number>();
      if (!gear) return map;
      const base = computeRefinedBaseStats(gear);
      if (base.atk) map.set('ATK', base.atk);
      if (base.matk) map.set('MATK', base.matk);
      if (base.def) map.set('DEF', base.def);
      for (const { stat, value } of getGearStatEffects(gear)) {
        if (Number.isFinite(value) && value !== 0) {
          map.set(stat, (map.get(stat) ?? 0) + value);
        }
      }
      return map;
    };
    /** 基礎攻防沿用整數格式，詞綴差值以實際效果的單位顯示。 */
    const formatDelta = (key: string, absVal: number): string => key.toUpperCase() === key
      ? `+${Math.round(absVal)} ${key}`
      : formatGearStatEffect(key, absVal, (label) => this.i18n.t(label));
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

  /** 清除上一欄位的詳情。重選同欄位時保留目前鑲嵌。 */
  selectSlot(slotId: EquipmentSlotId): void {
    if (slotId !== this.selectedSlot()) this.selectedSlotChanged.emit();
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

  /** 檢查開孔及其他角色的穿戴限制。 */
  protected canEditSockets(gear: GearInstance): boolean {
    return canManageGearSockets(gear, this.character().id, this.otherCharacters());
  }

  maxCardSlots(gear: GearInstance): number {
    return getCardSlotCount(gear.itemId, gear.quality ?? 0, gear);
  }

  /** 格式化裝備品質及欄位。比較區預設使用目前選取的欄位。 */
  metaText(gear: GearInstance, slotId = this.selectedSlot()): string {
    const def = getEquipmentById(gear.itemId);
    const meta = gearMetaText(gear, (key) => this.i18n.translate(key), slotId, { hideTier: true });
    const rare = def?.rare ? ` · ${this.i18n.translate('equipment.panel.rare')}` : '';
    const starter = def?.starter ? ` · ${this.i18n.translate('equipment.panel.starterGear')}` : '';
    return `${meta}${rare}${starter}`;
  }

  /** 依欄位建立裝備提示。 */
  private gearTooltip(gear: GearInstance, slotId: EquipmentSlotId): QualityTooltipContent {
    return buildGearTooltip(gear, this.character().job, this.manifestService.manifest(),
      (key, args) => this.i18n.t(key, args), this.i18n.locale(), slotId);
  }

  /** 共用裝備欄詳情與滑鼠提示的圖示列和分數標籤。 */
  gearDetail(gear: GearInstance) {
    return buildGearDetailFooter(gear, this.scoreOf(gear), this.manifestService.manifest(),
      (key, args) => this.i18n.t(key, args), this.i18n.locale());
  }

  baseStatsSummary(gear: GearInstance): string {
    return gearBaseStatsSummary(gear);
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
}
