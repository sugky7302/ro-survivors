import { compareGearStats } from './gear-comparison';
import { equipGearItem, expeditionGearPreview } from '@game/equipment';
/**
 * 角色面板 — 背包分頁（#cp-tab-inv）。
 * 使用 @game/inventory 的 filterAndSortInventory 與分類／排序常數，提供篩選、檢視、穿戴、保護、拆卡與販賣操作。
 */

import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  computed,
  inject,
  linkedSignal,
  input,
  output,
  signal,
  viewChild,
  ElementRef,
  type TemplateRef,
} from '@angular/core';
import { ItemPagesComponent, itemPages } from './item-pages.component';
import { NgTemplateOutlet } from '@angular/common';
import {
  FESTIVAL_FRAGMENT_IDS, INVENTORY_CATEGORIES, INVENTORY_SORT_OPTIONS, checkGearDiscard, filterAndSortInventory, gearWearer,
  type AccountStash, type GearInstance, type InventoryCategory, type InventorySortKey,
} from '@game/inventory';
import type { Character } from '@game/characters';
import {
  canConfirmForgeConversion, confirmForgeConversion, forgeAffixAt, type ForgeQuality, type ForgeRoll,
  type ForgeConversionPreview, FORGE_QUALITIES, getCardSlotCount, getEffectiveItemTier, getEquipmentById,
  canJobEquipItem, canDualWield, canEquipInSlot, readForgeState, characterForgePreview, convertCharacterGear, computeGearSellPrice,
  findOtherHolderName, canManageGearSockets,
} from '@game/equipment';
import {
  formatKeyedGearName, translateItemAssetName, gearBaseStatsSummary, gearMetaText, GEAR_SLOT_LABEL_KEYS, buildKeyedGearAffixLines, formatGearAffixLine,
} from '@web/ui/item';
import { getRarityByIndex } from '@web/shared/rarity';
import { EQUIPMENT_SLOTS, EquipmentSlotId, isHeadGearSlot } from '@game/items';
import { AssetManifestService, resolveManifestItemIconUrl } from '@web/adapters/assets';
import { localeKeySegment, TranslatePipe, TranslateService } from '@web/adapters/locale';
import {
  RoGearIconComponent, DetailFooterComponent, RoButtonDirective, RoQualityTooltipDirective,
  RoWindowComponent, type QualityTooltipContent,
} from '@web/ui/controls';
import { buildGearDetailFooter, buildGearTooltip, computeGearInstanceScore } from '@web/ui/inspect-gear';
import { getSkill } from '@game/skills';

/** 鐵匠精煉使用的礦石編號。 */
const MATERIAL_REFINE_ORES: ReadonlySet<number> = new Set([1010, 1011, 984, 985]);

/** 呈現背包清單與所選裝備。裝備操作依該實例的 UID 執行。 */
@Component({
  selector: 'ro-inv-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ItemPagesComponent, RoGearIconComponent, RoWindowComponent, RoButtonDirective, RoQualityTooltipDirective, NgTemplateOutlet, TranslatePipe, DetailFooterComponent],
  template: `
    <div class="browse-layout">
      <div class="inv-box inv-main">
        <div class="box-title">
          <span>{{ 'character.tabs.inventory' | translate }}</span>
          <span class="kafra">{{ stash().kafra }} {{ 'npc.currency.kafra' | translate }}</span>
        </div>

        <div class="inv-filters">
          @for (cat of categories; track cat.id) {
            <button
              type="button"
              class="pill-btn"
              [class.active]="category() === cat.id"
              [attr.data-category]="cat.id"
              [disabled]="cat.id !== 'all' && cat.id !== 'mats' && !categoryCounts()[cat.id] && category() !== cat.id"
              (click)="selectCategory(cat.id)"
            >
              {{ (cat.id === 'shield' && currentJob() === 'assassin'
                ? 'character.inventory.browse.shieldOrWeapon' : 'character.inventory.category.' + cat.id) | translate }} <small>{{ categoryCounts()[cat.id] }}</small>
            </button>
          }
          <label>
            <input type="checkbox" #mine [checked]="onlyCurrentJob()"
              (change)="onlyCurrentJob.set(mine.checked); tierFilter.set(null)" />
            {{ 'character.inventory.onlyMyJob' | translate }}
          </label>
        </div>

        @if (category() !== 'mats') {
          <div class="bulk-controls">
            @if (!bulkMode()) {
              @for (mode of bulkModes; track mode) {
                <button type="button" roButton size="small" [attr.data-bulk-mode]="mode" (click)="startBulk(mode)">
                  {{ ('character.bulk.' + mode) | translate }}
                </button>
              }
            } @else {
              <button type="button" roButton size="small" data-bulk-all (click)="selectAllBulk()">{{ 'character.bulk.all' | translate }}</button>
              <button type="button" roButton size="small" data-bulk-clear (click)="bulkIds.set([])">{{ 'character.bulk.clear' | translate }}</button>
              <button type="button" roButton size="small" data-bulk-exit (click)="startBulk(null)">{{ 'character.bulk.exit' | translate }}</button>
              <span>{{ 'character.bulk.selected' | translate }} {{ picked().length }}
                @if (bulkMode() === 'sell') { · {{ 'character.bulk.price' | translate }} {{ bulkPrice() }} }
              </span>
              <button type="button" roButton size="small" data-bulk-review [disabled]="!picked().length" (click)="reviewBulk()">
                {{ ('character.bulk.' + bulkMode()) | translate }}
              </button>
            }
          </div>
          <div class="inv-controls">
            <div class="inv-sort">
              @for (opt of sortOptions; track opt.id) {
                <button
                  type="button"
                  class="pill-btn small"
                  [class.active]="sortBy() === opt.id"
                  [attr.data-sort]="opt.id"
                  (click)="sortBy.set(opt.id)"
                >
                  {{ ('character.inventory.sort.' + opt.id) | translate }}
                </button>
              }
              <label>
                <input type="checkbox" #onlyUnread [disabled]="newGearCount() === 0" [checked]="onlyNew() && newGearCount() > 0"
                  (change)="onlyNew.set(onlyUnread.checked)" />
                {{ 'character.inventory.onlyNew' | translate }} <small>{{ newGearCount() }}</small>
              </label>
            </div>
            @if (category() === 'head') {
              <div class="inv-sort">
                <button type="button" class="pill-btn small" data-head="all" [class.active]="!headSlot()"
                  (click)="headSlot.set(undefined)">{{ 'character.inventory.browse.allHead' | translate }}</button>
                @for (slot of headSlots; track slot.id) {
                  <button type="button" class="pill-btn small" [attr.data-head]="slot.id"
                    [class.active]="headSlot() === slot.id" (click)="headSlot.set(slot.id)">
                    {{ slot.name | translate }}
                  </button>
                }
              </div>
            }
            @if (availableTiers().length > 1) {
            <div class="inv-sort">
              <button
                type="button"
                class="pill-btn small"
                [class.active]="tierFilter() === null"
                (click)="tierFilter.set(null)"
              >
                  {{ 'character.inventory.category.all' | translate }}
              </button>
              @for (t of availableTiers(); track t) {
                <button
                  type="button"
                  class="pill-btn small"
                  [attr.data-tier]="t" [class.active]="tierFilter() === t"
                  (click)="tierFilter.set(t)"
                >
                  <span class="quality-name" [attr.data-quality]="t - 1">T{{ t }}</span>
                </button>
              }
            </div>
            }
          </div>
        }

        @if (queryResult(); as res) {
          @if (res.kind === 'materials') {
            <div class="item-grid">
              @for (mat of res.items; track mat.itemId) {
                <div class="grid-cell mat-cell" tabindex="0" [attr.data-material]="mat.itemId"
                  [attr.aria-label]="materialName(mat.itemId) + ' ×' + mat.count"
                  [roQualityTooltip]="materialTooltip(mat.itemId, mat.count)">
                  @if (itemIcon(mat.itemId); as url) {
                    <img [src]="url" alt="" />
                  } @else {
                    <span>#{{ mat.itemId }}</span>
                  }
                  <span class="badge">×{{ mat.count }}</span>
                </div>
              } @empty {
                <div class="muted-empty">—</div>
              }
            </div>
          } @else {
            <ro-item-pages [index]="pager.index()" [count]="pager.pages()"
              (pageChange)="pager.index.set($event); selectedUid.set(null); grid.scrollTop = 0" />
            <div class="item-grid" #grid>
              @for (gear of visibleGear(); track gear.uid) {
                <button
                  type="button"
                  class="grid-cell gear-cell"
                  [class.sel]="bulkMode() ? pickedIds().has(gear.uid) : selectedUid() === gear.uid"
                  [attr.aria-pressed]="bulkMode() ? pickedIds().has(gear.uid) : null"
                  [disabled]="!!bulkMode() && !eligibleIds().has(gear.uid)"
                  [class.equipped]="isEquippedByCurrent(gear.uid)"
                  [attr.data-uid]="gear.uid"
                  [attr.aria-label]="displayName(gear)"
                  [roQualityTooltip]="gearTooltip(gear)"
                  (click)="chooseGear(gear)"
                >
                  <ro-gear-icon [itemId]="gear.itemId" [quality]="gear.quality"
                    [equipped]="isEquippedByCurrent(gear.uid)" [refine]="gear.refine ?? 0"
                    [locked]="gear.safe ?? false" [fresh]="gear.isNew ?? false" [blocked]="!usable(gear)" />
                </button>
              } @empty {
                <div class="muted-empty">—</div>
              }
            </div>
          }
        }
      </div>

      <div class="inv-box browse-detail quality-card">
        @if (bulkMode()) {
          @if (picked().length) {
            <b>{{ 'character.bulk.selected' | translate }} {{ picked().length }}</b>
            <ng-container [ngTemplateOutlet]="bulkList" [ngTemplateOutletContext]="{ $implicit: picked() }" />
          } @else { <div class="empty-note">{{ 'character.bulk.hint' | translate }}</div> }
        } @else if (socketPanel(); as panel) {
          <ng-container [ngTemplateOutlet]="panel" />
        } @else if (selectedGear(); as gear) {
          <div class="detail-head">
            <b class="quality-name" [attr.data-quality]="gear.quality ?? 0">{{ displayName(gear) }}</b>
          </div>
          <div class="detail-meta gear-meta">{{ gearMeta(gear) }}</div>
          @if (baseStatsText(gear); as stats) {
            <div class="detail-meta base-stats">{{ stats }}</div>
          }
          @if (affixLines(gear); as lines) {
            @if (lines.length) {
              <ul class="bonus-list" role="list">
                @for (line of lines; track $index) {
                  <li [class.accent]="line.source === 'fixed'">{{ affixLineText(line) }}</li>
                }
              </ul>
            }
          }
          <ro-detail-footer [details]="gearDetail(gear)" />
          @for (comparison of gearComparisons(); track comparison.slotId) {
            <section class="gear-comparison" [attr.data-gear-comparison]="comparison.slotId">
              <b>{{ 'equipment.panel.equipped' | translate }} · {{ comparison.slotLabel | translate }} · {{ displayName(comparison.current) }}</b>
              <div class="score-delta" [class.up]="comparison.score > 0" [class.down]="comparison.score < 0">GS {{ comparison.score > 0 ? '+' : '' }}{{ comparison.score }}</div>
              @for (line of comparison.gain; track $index) {
                <div class="up">{{ 'equipment.panel.youGain' | translate }} · {{ line }}</div>
              }
              @for (line of comparison.lose; track $index) {
                <div class="down">{{ 'equipment.panel.youLose' | translate }} · {{ line.startsWith('+') ? line.slice(1) : line }}</div>
              }
              @if (!comparison.gain.length && !comparison.lose.length) {
                <div>{{ 'equipment.panel.noStatChanges' | translate }}</div>
              }
            </section>
          }
          @for (comparison of buildChanges(); track comparison.slot) {
            <details data-build-change>
              <summary>{{ 'character.buildChange.title' | translate }}
                @if (equipTargets().length > 1) { · {{ ('character.inventory.browse.' + comparison.slot) | translate }} }
              </summary>
              @for (line of comparison.rows; track line.key) {
                <div>{{ ('character.buildChange.' + line.key) | translate }} {{ line.before }} → {{ line.after }}</div>
              }
            </details>
          }
          <div class="detail-actions">
            @if (conversionFor(gear) && !holderOf(gear.uid)) {
              <button type="button" roButton size="small" data-open-conversion (click)="openConversion(gear)">
                {{ 'equipment.forge.convert' | translate }}
              </button>
            }
            @if (isEquippedByCurrent(gear.uid)) {
              <button type="button" roButton size="small" variant="primary" data-gear-primary
                (click)="unequipItem.emit(gear.uid)">{{ 'equipment.actions.unequip' | translate }}</button>
            } @else {
              @for (target of equipTargets(); track target.slotId) {
                <button type="button" roButton size="small" variant="primary" data-gear-primary
                  [attr.data-equip-slot]="target.slotId" (click)="equipItem.emit({ uid: gear.uid, slotId: target.slotId })">
                  {{ 'equipment.actions.equip' | translate }}
                  @if (equipTargets().length > 1) {
                    · {{ ('character.inventory.browse.' + target.slotId) | translate }}
                    <small class="replacement">{{ target.current
                      ? ('character.inventory.browse.replace' | translate: { name: displayName(target.current) })
                      : ('character.inventory.browse.empty' | translate) }}</small>
                  }
                </button>
              } @empty {
                <button type="button" roButton size="small" disabled>{{ 'equipment.actions.equip' | translate }}</button>
              }
            }
            <button
              type="button"
              roButton
              size="small"
              (click)="toggleProtect.emit({ uid: gear.uid, safe: !gear.safe })"
            >
              {{ 'character.inventory.protect' | translate }}
            </button>
            @if (gear.forge === undefined && filledCards(gear) > 0) {
              <button
                type="button"
                roButton
                size="small"
                (click)="stripCards.emit(gear.uid)"
              >
                {{ 'card.socket.remove' | translate }}
              </button>
            }
            @if (gear.forge !== undefined ? canEditSockets(gear) : maxCards(gear) > 0) {
              <button
                type="button"
                roButton
                size="small"
                [attr.data-open-card-socket]="gear.uid"
                (click)="openSocketCards.emit(gear.uid)"
              >
                {{ 'card.socket.title' | translate }}
              </button>
            }
            <button
              type="button"
              roButton
              size="small"
              variant="danger"
              [disabled]="!!gear.safe || isStarter(gear.itemId) || !!holderOf(gear.uid) || isEquippedByCurrent(gear.uid)"
              (click)="sellItem.emit(gear.uid)"
            >
              {{ 'character.inventory.sell' | translate }} ({{ sellPrice(gear) }})
            </button>
            <!-- 使用者 2026-12-08：裝備丟棄（不能販賣的新手裝備也能丟）。 -->
            <button
              type="button"
              roButton
              size="small"
              data-discard
              [disabled]="!canDiscard(gear)"
              [attr.title]="discardBlockKey(gear) ? (discardBlockKey(gear)! | translate) : null"
              (click)="openDiscard(gear)"
            >
              {{ 'equipment.discard.action' | translate }}
            </button>
          </div>
          @if (discardBlockKey(gear); as reason) {
            <p class="discard-reason ro-shortage" data-discard-reason>{{ reason | translate }}</p>
          }
        } @else {
          <div class="empty-note">{{ 'character.inventory.selectItemHint' | translate }}</div>
        }
      </div>
    </div>
    <ng-template #bulkList let-items>
      <ul class="bulk-list">
        @for (item of items; track item.uid) {
          <li><b [class]="rarityCls(item)">{{ displayName(item) }}</b> · {{ qualityLabel(item) | translate }}
            · {{ 'equipment.discard.refine' | translate }} +{{ item.refine ?? 0 }}
            · {{ 'equipment.discard.sockets' | translate }} {{ filledCards(item) }}/{{ maxCards(item) }}
            · {{ 'character.bulk.jewels' | translate }} {{ item.jewels?.length ?? 0 }}</li>
        }
      </ul>
    </ng-template>
    <dialog #bulkDialog class="bulk-dialog" aria-labelledby="bulk-heading" (cancel)="closeBulkReview()" (close)="review.set(null)">
      @if (review(); as items) {
        <ro-window [windowTitle]="('character.bulk.' + bulkMode()) | translate" [closable]="true"
          [closeLabel]="'equipment.discard.cancel' | translate" (closed)="closeBulkReview()">
          <h2 id="bulk-heading">{{ ('character.bulk.' + bulkMode()) | translate }} · {{ items.length }}</h2>
          @if (bulkMode() === 'sell') { <p>{{ 'character.bulk.price' | translate }} {{ bulkPrice() }}</p> }
          <p>{{ 'character.bulk.irreversible' | translate }}</p>
          <p>{{ 'equipment.discard.socketNote' | translate }}</p>
          <ng-container [ngTemplateOutlet]="bulkList" [ngTemplateOutletContext]="{ $implicit: items }" />
          @if (reviewValuable()) {
            <label><input type="checkbox" data-bulk-arm [checked]="bulkArmed()" (change)="bulkArmed.set(!bulkArmed())" />
              {{ 'character.bulk.valuable' | translate }}</label>
          }
          <div class="conversion-actions">
            <button type="button" roButton (click)="closeBulkReview()">{{ 'equipment.discard.cancel' | translate }}</button>
            <button type="button" roButton variant="danger" data-bulk-confirm [disabled]="reviewValuable() && !bulkArmed()"
              (click)="confirmBulk()">{{ ('character.bulk.' + bulkMode()) | translate }}</button>
          </div>
        </ro-window>
      }
    </dialog>
    <dialog #discardDialog class="discard-dialog" aria-labelledby="discard-heading" (close)="closeDiscard()">
      @if (discardTarget(); as gear) {
        <ro-window [windowTitle]="'equipment.discard.title' | translate" [closable]="true"
          [closeLabel]="'equipment.discard.cancel' | translate" (closed)="closeDiscard()">
          <h1 id="discard-heading" class="discard-heading">{{ displayName(gear) }}</h1>
          <div class="discard-item">
            <ro-gear-icon [itemId]="gear.itemId" [quality]="gear.quality" />
            <ul class="discard-meta">
              <li>{{ 'equipment.discard.quality' | translate }}: <b [class]="rarityCls(gear)">{{ qualityLabel(gear) | translate }}</b></li>
              <li>{{ 'equipment.discard.refine' | translate }}: <b>+{{ gear.refine ?? 0 }}</b></li>
              <li>{{ 'equipment.discard.sockets' | translate }}: <b>{{ filledCards(gear) }}/{{ maxCards(gear) }}</b></li>
            </ul>
          </div>
          <p class="discard-note">{{ 'equipment.discard.socketNote' | translate }}</p>
          <p class="discard-note">{{ 'equipment.discard.noRecover' | translate }}</p>
          @if (discardValuable()) {
            <p class="discard-warning" role="alert" data-discard-warning>{{ 'equipment.discard.warning' | translate }}</p>
            @if (!discardArmed()) {
              <div class="btn-row">
                <button type="button" roButton (click)="closeDiscard()">{{ 'equipment.discard.cancel' | translate }}</button>
                <button type="button" roButton variant="primary" data-discard-arm (click)="discardArmed.set(true)">
                  {{ 'equipment.discard.arm' | translate }}
                </button>
              </div>
            } @else {
              <p class="discard-warning" data-discard-armed>{{ 'equipment.discard.armed' | translate }}</p>
              <div class="btn-row">
                <button type="button" roButton (click)="closeDiscard()">{{ 'equipment.discard.cancel' | translate }}</button>
                <button type="button" roButton variant="danger" data-discard-confirm (click)="confirmDiscard()">
                  {{ 'equipment.discard.confirm' | translate }}
                </button>
              </div>
            }
          } @else {
            <div class="btn-row">
              <button type="button" roButton (click)="closeDiscard()">{{ 'equipment.discard.cancel' | translate }}</button>
              <button type="button" roButton variant="danger" data-discard-confirm (click)="confirmDiscard()">
                {{ 'equipment.discard.confirm' | translate }}
              </button>
            </div>
          }
        </ro-window>
      }
    </dialog>
    <dialog #conversionDialog aria-labelledby="forge-convert-heading" class="conversion-dialog" (close)="clearConversion()">
      @if (conversion(); as review) {
        <ro-window [windowTitle]="'equipment.forge.convert' | translate">
          <h1 id="forge-convert-heading">{{ displayName(review.gear) }}</h1>
          <p>{{ 'equipment.forge.compareQuality' | translate:
            { before: qualityName(review.preview.start), after: qualityName(review.preview.quality), level: review.preview.level } }}</p>
          @if (convertedScore(); as score) {
            <p>{{ 'equipment.forge.compareScore' | translate: { before: score.before, after: score.after } }}</p>
          }
          <p>{{ 'equipment.forge.compareSockets' | translate:
            { cards: review.preview.cards.length, jewels: review.preview.jewels.length } }}</p>
          @if (review.preview.returnedCards.length || review.preview.returnedJewels.length) {
            <p>{{ 'equipment.forge.returnSockets' | translate:
              { cards: review.preview.returnedCards.length, jewels: review.preview.returnedJewels.length } }}</p>
          }
          @if (review.preview.rolls.length) {
            <fieldset>
              <legend>{{ 'equipment.forge.keepAffixes' | translate }}</legend>
              @for (roll of review.preview.rolls; track $index) {
                <label>
                  <input type="checkbox" [checked]="keptAffixes().has($index)" (change)="toggleAffix($index)" />
                  {{ conversionAffixLabel(review.preview.quality, roll) }}
                </label>
              }
            </fieldset>
          }
          @if (skillAffixesKept(); as count) {
            <p>{{ 'equipment.forge.conversionSkills' | translate: { count } }}</p>
          }
          <p>{{ 'equipment.forge.conversionHint' | translate }}</p>
          <div roWindowFooter class="conversion-actions">
            <button type="button" roButton autofocus (click)="conversionDialog.close()">
              {{ 'character.save.cancel' | translate }}
            </button>
            <button type="button" roButton variant="primary" data-confirm-conversion
              [disabled]="!convertedScore()" (click)="applyConversion()">
              {{ 'equipment.forge.confirmConversion' | translate }}
            </button>
          </div>
        </ro-window>
      }
    </dialog>
  `,
  styles: `
    .conversion-dialog,
    :is(.bulk-dialog, .discard-dialog) {
      width: min(570px, calc(100vw - 24px));
      padding: 0;
      border: 0;
      color: var(--ro-text);
      background: transparent;
    }

    .conversion-dialog:modal,
    :is(.bulk-dialog, .discard-dialog):modal {
      overscroll-behavior: contain;
    }

    .conversion-dialog::backdrop,
    :is(.bulk-dialog, .discard-dialog)::backdrop {
      overflow: hidden;
      overscroll-behavior: contain;
      background: rgb(15 20 40 / 0.56);
    }

    .conversion-dialog h1,
    :is(.bulk-dialog, .discard-dialog) h1 {
      margin: 0 0 6px;
      font-size: 1.25rem;
    }

    .conversion-dialog :is(p, fieldset) {
      margin: 0 0 8px;
    }

    .conversion-dialog label {
      display: inline-flex;
      align-items: center;
      margin-inline-end: 10px;
    }

    .conversion-actions {
      display: flex;
      justify-content: space-between;
      padding: 8px;
    }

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

    .browse-detail {
      position: sticky;
      top: 0;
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

    .kafra {
      font-size: var(--fs-xs);
      color: var(--ro-gold);
    }

    .inv-filters,
    .inv-sort {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }

    .inv-controls {
      display: flex;
      flex-direction: column;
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

    .replacement { display: block; white-space: normal; font-weight: 400; }
    .item-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(46px, 1fr));
      gap: 6px;
      max-height: 360px;
      overflow-y: auto;
    }

    .grid-cell {
      position: relative;
      height: 46px;
      border-radius: 9px;
      border: 1px solid var(--ro-slot-border);
      background: var(--ro-slot);
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      font-size: 10px;
    }

    .grid-cell img {
      width: 28px;
      height: 28px;
      image-rendering: pixelated;
    }

    .gear-cell {
      padding: 0;
      border: 0;
      background: transparent;
    }

    .gear-cell ro-gear-icon { --gear-icon-size: 100%; }
    .bulk-controls { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
    .bulk-list { max-height: 24vh; overflow: auto; }
    .gear-cell:disabled { opacity: .55; }
    .gear-cell[aria-pressed=true]::after { content: '✓'; position: absolute; top: 0; left: 0; background: #245896; color: white; }
    .gear-cell.sel { outline: 2px solid var(--ro-blue-2); }
    .gear-cell.equipped:not(.sel) { outline: 1px solid var(--success); }

    .badge {
      position: absolute;
      right: 2px;
      bottom: 1px;
      font-size: 10px;
      font-weight: 900;
      color: var(--ro-blue-3);
    }

    .empty-note {
      color: var(--ro-muted);
      font-size: var(--fs-sm);
      padding: 4px;
    }

    .gear-comparison, ro-detail-footer + [data-build-change] { margin-block-start: 1em; }
    .gear-comparison {
      display: grid;
      gap: 4px;
      font-size: var(--fs-xs);
      overflow-wrap: anywhere;
    }
    .score-delta { font-weight: 900; }
    .gear-comparison .up { color: var(--success); }
    .gear-comparison .down { color: var(--danger); }
    .detail-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }

    .detail-meta {
      font-size: var(--fs-xs);
      color: var(--ro-muted);
    }

    .gear-meta {
      overflow-wrap: break-word;
    }

    .bonus-list {
      margin: 0;
      padding: 0;
      list-style: none;
      font-size: var(--fs-xs);
      color: var(--ro-text);
    }

    .bonus-list li.accent {
      color: var(--ro-blue-3);
      font-weight: 800;
    }

    .detail-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .muted-empty {
      color: var(--ro-muted);
      font-size: var(--fs-sm);
    }

    :is(.r0, .r1, .r2, .r3, .r4, .r5) { color: var(--quality-light-ink); }

    @media (max-width: 720px) {
      .browse-layout {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class InvTabComponent {
  private readonly manifestService = inject(AssetManifestService);
  private readonly i18n = inject(TranslateService);
  private readonly changeDetector = inject(ChangeDetectorRef);

  readonly character = input.required<Character>();
  readonly stash = input.required<AccountStash>();
  /** 角色視窗交給右側詳情顯示的插卡面板。 */
  readonly socketPanel = input<TemplateRef<unknown> | null>(null);
  readonly otherCharacters = input<
    readonly {
      readonly id: string;
      readonly name: string;
      readonly equipped: Readonly<Record<string, string>>;
    }[]
  >([]);

  readonly equipItem = output<{ readonly uid: string; readonly slotId: EquipmentSlotId }>();
  /** 送出目前角色要卸下的裝備 UID。 */
  readonly unequipItem = output<string>();
  readonly toggleProtect = output<{ readonly uid: string; readonly safe: boolean }>();
  readonly stripCards = output<string>();
  readonly openSocketCards = output<string>();

  /** 允許未穿戴且未被其他角色使用的有孔裝備直接鑲嵌。 */
  protected canEditSockets(gear: GearInstance): boolean {
    return canManageGearSockets(gear, this.character().id, this.otherCharacters());
  }
  readonly sellItem = output<string>();
  /** 丟棄選取裝備（使用者 2026-12-08）。 */
  readonly discardItem = output<string>();
  readonly readGear = output<string>();
  readonly converted = output<NonNullable<ReturnType<typeof convertCharacterGear>>>();

  protected readonly conversionDialog = viewChild.required<ElementRef<HTMLDialogElement>>('conversionDialog');
  /** 丟棄確認視窗（`<dialog>` 元素）。 */
  private readonly discardDialogElement = viewChild<ElementRef<HTMLDialogElement>>('discardDialog');

  /** 取得丟棄確認視窗元素（可能尚未建立）。 */
  private discardDialogRef(): HTMLDialogElement | undefined {
    return this.discardDialogElement()?.nativeElement;
  }
  /** 丟棄確認視窗的目標裝備；null 表示視窗關閉。 */
  protected readonly discardTarget = signal<GearInstance | null>(null);
  /** 高價值裝備的第二段確認是否已按下。 */
  protected readonly discardArmed = signal(false);

  protected readonly conversion = signal<{ readonly gear: GearInstance; readonly preview: ForgeConversionPreview } | null>(null);
  protected readonly keptAffixes = signal<ReadonlySet<number>>(new Set());
  protected readonly skillAffixesKept = computed(() => this.conversion()?.preview.rolls
    .filter((roll, index) => roll.stat === 'skill' && this.keptAffixes().has(index)).length ?? 0);
  protected readonly convertedScore = computed(() => {
    const entry = this.conversion();
    if (!entry) return undefined;
    const keep = this.keptAffixes();
    if (!canConfirmForgeConversion(entry.preview, keep)) return undefined;
    const result = confirmForgeConversion(entry.gear, entry.preview, keep, () => 0.5);
    if (!result) return undefined;
    const { job } = this.character();
    return { before: computeGearInstanceScore(entry.gear, job), after: computeGearInstanceScore(result, job) };
  });

  /** 預覽已登錄、符合轉換資格的裝備。 */
  protected conversionFor(gear: GearInstance): ForgeConversionPreview | undefined {
    return characterForgePreview(gear);
  }

  /** 開啟確認視窗並預設選取可完整保留的候選。 */
  /** 丟棄檢查（穿戴中、受保護、別的角色穿戴都會被擋下）。 */
  protected discardCheck(gear: GearInstance) {
    return checkGearDiscard(this.stash(), gear.uid, { id: this.character().id, equipped: this.character().equipped },
      this.otherCharacters());
  }

  /** 能不能丟這件裝備。 */
  protected canDiscard(gear: GearInstance): boolean {
    return this.discardCheck(gear).canDiscard;
  }

  /** 不能丟時回傳原因語言 key（給按鈕的 tooltip 與說明行）。 */
  protected discardBlockKey(gear: GearInstance): string | null {
    const reason = this.discardCheck(gear).reason;
    return reason ? `equipment.discard.reason.${reason}` : null;
  }

  /** 丟棄後是否要兩段確認（稀有以上、精煉 +1 以上或鑲嵌東西）。 */
  protected discardValuable(): boolean {
    const gear = this.discardTarget();
    return gear ? this.discardCheck(gear).valuable : false;
  }

  /** 開啟丟棄確認視窗（高價值裝備從第一段開始）。 */
  protected openDiscard(gear: GearInstance): void {
    if (!this.canDiscard(gear)) return;
    this.discardTarget.set(gear);
    this.discardArmed.set(false);
    const dialog = this.discardDialogRef();
    // 測試環境沒有 `showModal()`，改用 open 屬性（瀏覽器一律走 showModal）。
    if (typeof dialog?.showModal === 'function') dialog.showModal();
    else dialog?.setAttribute('open', '');
  }

  /** 關閉丟棄確認視窗並清掉狀態。 */
  protected closeDiscard(): void {
    this.discardTarget.set(null);
    this.discardArmed.set(false);
    const dialog = this.discardDialogRef();
    if (typeof dialog?.close === 'function') dialog.close();
    else dialog?.removeAttribute('open');
  }

  /** 確認丟棄：送出事件，由角色面板寫入存檔。 */
  protected confirmDiscard(): void {
    const gear = this.discardTarget();
    if (!gear) return;
    this.discardItem.emit(gear.uid);
    this.closeDiscard();
  }

  protected openConversion(gear: GearInstance): void {
    const preview = this.conversionFor(gear);
    if (!preview || this.holderOf(gear.uid)) return;
    const all = new Set(preview.rolls.map((_, index) => index));
    this.keptAffixes.set(canConfirmForgeConversion(preview, all) ? all : new Set());
    this.conversion.set({ gear, preview });
    this.changeDetector.detectChanges();
    this.conversionDialog().nativeElement.showModal();
  }

  /** 切換保留的舊詞條。 */
  protected toggleAffix(index: number): void {
    const next = new Set(this.keptAffixes());
    if (next.has(index)) next.delete(index);
    else next.add(index);
    this.keptAffixes.set(next);
  }

  /** 依現有庫存再次驗證，在確認後才送出轉換。 */
  protected applyConversion(): void {
    const entry = this.conversion();
    if (!entry || this.holderOf(entry.gear.uid)) return;
    const update = convertCharacterGear(this.character(), this.stash(), entry.gear, this.keptAffixes());
    if (!update) return;
    this.clearConversion();
    this.conversionDialog().nativeElement.close();
    this.converted.emit(update);
  }

  /** 清除關閉前的暫存預覽。 */
  protected clearConversion(): void {
    this.conversion.set(null);
  }

  /** 取得新制品質的語系名稱。 */
  /** 裝備品質名稱（給丟棄確認視窗用）。 */
  protected qualityLabel(gear: GearInstance): string {
    const quality = gear.quality ?? 0;
    return getRarityByIndex(quality).name;
  }

  protected qualityName(quality: ForgeQuality): string {
    return this.i18n.t(`equipment.forge.quality.${FORGE_QUALITIES[quality].key}`);
  }

  /** 顯示轉換後的指定技能或主素質。 */
  protected conversionAffixLabel(quality: ForgeQuality, roll: ForgeRoll): string {
    const affix = forgeAffixAt(quality, roll);
    return affix.skill
      ? this.i18n.t('equipment.forge.skillDamage', {
          skill: this.i18n.t(`skill.${localeKeySegment(affix.skill)}.name`), percent: Math.round(affix.value * 100),
        })
      : `+${affix.value} ${affix.stat.toUpperCase()}`;
  }


  readonly categories = INVENTORY_CATEGORIES;
  readonly sortOptions = INVENTORY_SORT_OPTIONS;

  readonly currentJob = computed(() => this.character().promotion ?? this.character().job);
  readonly headSlots = EQUIPMENT_SLOTS.filter(slot => isHeadGearSlot(slot.gear));
  readonly headSlot = signal<EquipmentSlotId | undefined>(undefined);

  /** 離開頭飾時清除部位條件。階級與排序沿用玩家目前的選擇。 */
  selectCategory(category: InventoryCategory): void {
    if (this.category() !== category) this.headSlot.set(undefined);
    if (category === 'mats') this.startBulk(null);
    this.category.set(category);
  }

  readonly category = signal<InventoryCategory>('all');
  readonly sortBy = signal<InventorySortKey>('gs');
  readonly tierFilter = signal<number | null>(null);
  readonly onlyCurrentJob = signal<boolean>(false);
  readonly onlyNew = signal(false);
  readonly selectedUid = signal<string | null>(null);

  private readonly inventoryMetadata = computed(() => {
    const char = this.character();
    return new Map(this.stash().inventory.flatMap((gear) => {
      const def = getEquipmentById(gear.itemId);
      return def ? [[gear.uid, {
          slot: def.slot,
          tier: getEffectiveItemTier(gear, 1),
          score: computeGearInstanceScore(gear, char.job),
          usable: canJobEquipItem(this.currentJob(), gear.itemId),
          offHandWeapon: canDualWield(this.currentJob(), def),
      }] as const] : [];
    }));
  });

  /** 分類計數共用階級與新裝備條件，頭飾細分只限制目前的清單。 */
  private query(category: InventoryCategory, tier: number | null, onlyNew: boolean,
    sortBy: InventorySortKey = 'new', headSlot?: EquipmentSlotId) {
    const metadata = this.inventoryMetadata();
    return filterAndSortInventory(
      this.stash(), this.character().id,
      { category, tier, onlyNew, sortBy, headSlot, onlyForCurrentJob: this.onlyCurrentJob() },
      (gear) => metadata.get(gear.uid),
    );
  }

  readonly newGearCount = computed(() => this.query('all', null, true).items.length);
  readonly availableTiers = computed(() => {
    const inventory = this.query('all', null, false);
    const metadata = this.inventoryMetadata();
    if (inventory.kind !== 'gear') return [];
    return [...new Set(inventory.items.map((gear) => metadata.get(gear.uid)!.tier))].sort((a, b) => a - b);
  });
  readonly effectiveTier = computed(() => this.availableTiers().length > 1 ? this.tierFilter() : null);
  readonly filterNewGear = computed(() => this.onlyNew() && this.newGearCount() > 0);
  readonly categoryCounts = computed(() => Object.fromEntries(this.categories.map(({ id }) => [
    id, this.query(id, this.effectiveTier(), this.filterNewGear()).items.length,
  ])));
  readonly queryResult = computed(() =>
    this.query(this.category(), this.effectiveTier(), this.filterNewGear(), this.sortBy(), this.headSlot()),
  );

  readonly bulkModes = ['sell', 'discard'] as const;
  readonly bulkMode = signal<'sell' | 'discard' | null>(null);
  readonly review = signal<readonly GearInstance[] | null>(null);
  readonly bulkArmed = signal(false);
  readonly reviewValuable = computed(() => this.review()?.some(item => this.discardCheck(item).valuable));
  readonly bulkDialogRef = viewChild.required<ElementRef<HTMLDialogElement>>('bulkDialog');
  readonly bulkAction = output<{ mode: 'sell' | 'discard'; items: readonly GearInstance[] }>();
  readonly eligibleIds = computed(() => {
    const result = this.queryResult();
    return new Set(result.kind === 'gear' && this.bulkMode() ? result.items.filter(item => this.canDiscard(item)
      && !readForgeState(item)?.pending && (this.bulkMode() !== 'sell' || !this.isStarter(item.itemId))).map(item => item.uid) : []);
  });
  readonly bulkIds = linkedSignal<ReadonlySet<string>, string[]>({
    source: this.eligibleIds,
    computation: (eligible, previous) => previous?.value.filter(uid => eligible.has(uid)) ?? [],
  });
  readonly pickedIds = computed(() => new Set(this.bulkIds().filter(uid => this.eligibleIds().has(uid))));
  readonly picked = computed(() => this.stash().inventory.filter(item => this.pickedIds().has(item.uid)));
  readonly bulkPrice = computed(() => this.picked().reduce((total, item) => total + this.sellPrice(item), 0));

  /** 切換批量操作時清空原先的選取。 */
  startBulk(mode: 'sell' | 'discard' | null): void {
    this.bulkMode.set(mode);
    this.bulkIds.set([]);
  }

  /** 選取目前篩選結果中所有可操作的裝備，包含其他頁。 */
  selectAllBulk(): void {
    this.bulkIds.set([...this.eligibleIds()]);
  }

  /** 批量模式切換勾選，一般模式顯示詳情並標記已讀。 */
  chooseGear(gear: GearInstance): void {
    if (!this.bulkMode()) {
      this.selectedUid.set(gear.uid);
      this.readGear.emit(gear.uid);
    } else if (this.eligibleIds().has(gear.uid)) {
      const ids = new Set(this.pickedIds());
      if (!ids.delete(gear.uid)) ids.add(gear.uid);
      this.bulkIds.set([...ids]);
    }
  }

  /** 固定待確認清單，讓玩家核對數量、售價與貴重裝備。 */
  reviewBulk(): void {
    if (!this.picked().length) return;
    this.review.set(this.picked());
    this.bulkArmed.set(false);
    const dialog = this.bulkDialogRef().nativeElement;
    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute('open', '');
  }

  /** 關閉確認視窗並清空快照，讓取消後可繼續調整選取。 */
  closeBulkReview(): void {
    const dialog = this.bulkDialogRef().nativeElement;
    if (dialog.close) dialog.close();
    else dialog.removeAttribute('open');
    this.review.set(null);
  }

  /** 確認後再次比對清單，裝備或篩選結果改變時取消本次操作。 */
  confirmBulk(): void {
    const items = this.review();
    const mode = this.bulkMode();
    if (!items || !mode || (this.reviewValuable() && !this.bulkArmed())) return;
    if (items.length === this.picked().length && items.every((item, index) => item === this.picked()[index])) {
      this.bulkAction.emit({ mode, items });
      this.startBulk(null);
    }
    this.closeBulkReview();
  }

  readonly pager = itemPages(48, () => this.queryResult().items.length, () => [
    this.character().id, this.category(), this.headSlot(), this.effectiveTier(), this.filterNewGear(),
    this.onlyCurrentJob(), this.sortBy(),
  ].join('/'));
  readonly visibleGear = computed(() => {
    const result = this.queryResult();
    const first = this.pager.offset();
    return result.kind === 'gear' ? result.items.slice(first, first + this.pager.size) : [];
  });

  readonly selectedGear = computed<GearInstance | null>(() => {
    const res = this.queryResult();
    if (res.kind !== 'gear') return null;
    const uid = this.selectedUid();
    if (!uid) return null;
    return this.visibleGear().find(g => g.uid === uid) ?? null;
  });

  /** 只對未穿戴且可用的實例提供目標。雙持與飾品同時列出兩個欄位和換下的裝備。 */
  readonly equipTargets = computed(() => {
    const gear = this.selectedGear();
    if (!gear || this.isEquippedByCurrent(gear.uid) || this.holderOf(gear.uid) || readForgeState(gear)?.pending ||
        !canJobEquipItem(this.currentJob(), gear.itemId)) return [];
    const def = getEquipmentById(gear.itemId);
    return EQUIPMENT_SLOTS.filter(slot => canEquipInSlot(def, slot.id, this.currentJob())).map(({ id }) => ({
      slotId: id, current: this.stash().inventory.find(item => item.uid === this.character().equipped[id]),
    }));
  });

  /** 只列出會換下裝備的目標欄位，保留雙持與雙飾品各自的差值。 */
  readonly gearComparisons = computed(() => {
    const gear = this.selectedGear();
    if (!gear) return [];
    return this.equipTargets().flatMap(({ slotId, current }) => current ? [{
      slotId, current, slotLabel: this.equipTargets().length > 1 ? 'character.inventory.browse.' + slotId : GEAR_SLOT_LABEL_KEYS[slotId],
      score: this.scoreOf(gear) - this.scoreOf(current),
      ...compareGearStats(current, gear, key => this.i18n.t(key)),
    }] : []);
  });

  /** 預覽選定實例取代不同欄位時的差異，不改動穿戴或天賦點數。 */
  readonly buildChanges = computed(() => {
    const gear = this.selectedGear();
    const targets = this.equipTargets();
    if (!gear || !targets.length) return [];
    const hero = this.character();
    const stash = this.stash();
    const before = expeditionGearPreview(hero, stash);
    const keys = ['hit', 'interval', 'dps', 'aspd', 'meteor', 'discovery', 'gold', 'explorer'] as const;
    return targets.flatMap(({ slotId }) => {
      const result = equipGearItem(hero, stash, gear.uid, slotId, this.otherCharacters());
      if (!result.ok) return [];
      const after = expeditionGearPreview(result.character, stash);
      const rows = keys.filter(key => before[key] !== after[key]).map(key =>
        ({ key, before: before[key], after: after[key] }));
      return rows.length ? [{ slot: slotId, rows }] : [];
    });
  });

  /** 從目前素材清單取得裝備圖示，缺少素材時交給預設圖示。 */
  itemIcon(itemId: number): string | null {
    const manifest = this.manifestService.manifest();
    return manifest ? resolveManifestItemIconUrl(manifest, itemId) : null;
  }

  /** 材料名稱：優先採用語系的素材名稱，沒有時沿用素材庫名稱。 */
  protected materialName(itemId: number): string {
    const raw = this.manifestService.manifest()?.items[String(itemId)]?.name ?? `#${itemId}`;
    return translateItemAssetName(itemId, raw, (key) => this.i18n.t(key));
  }

  /** 材料格的提示：名稱、持有數量、說明與用途。 */
  materialTooltip(itemId: number, count: number): QualityTooltipContent {
    const t = (key: string, args?: Record<string, string | number>) => this.i18n.t(key, args);
    const lines: string[] = [];
    const descKey = `equipment.${itemId}.description`;
    const description = t(descKey);
    if (description !== descKey) lines.push(description.replace(/\+\d+/g, '**$&**'));
    const usageKey = FESTIVAL_FRAGMENT_IDS.includes(itemId)
      ? 'character.inventory.material.usageFestival'
      : MATERIAL_REFINE_ORES.has(itemId) ? 'character.inventory.material.usageRefine' : null;
    if (usageKey) lines.push(t(usageKey));
    const icon = this.itemIcon(itemId);
    return {
      title: this.materialName(itemId),
      quality: 0,
      body: {
        subtitle: t(FESTIVAL_FRAGMENT_IDS.includes(itemId) ? 'character.inventory.material.kindFragment' : 'character.inventory.material.kindOre'),
        quantity: count,
        ...(icon ? { icon } : {}),
        lines,
        plainLines: true,
      },
    };
  }

  /** 用丟棄規則的穿戴判斷辨識目前角色穿戴的實例。 */
  isEquippedByCurrent(uid: string): boolean {
    return gearWearer(uid, this.character()) === 'self';
  }

  holderOf(uid: string): string | null {
    return findOtherHolderName(uid, this.character().id, this.otherCharacters());
  }

  displayName(gear: GearInstance): string {
    return formatKeyedGearName(gear, (key) => this.i18n.t(key), this.i18n.locale());
  }

  rarityCls(gear: GearInstance): string {
    return getRarityByIndex(gear.quality ?? 0).cls;
  }

  scoreOf(gear: GearInstance): number {
    return computeGearInstanceScore(gear, this.character().job);
  }

  /** 沿用背包格子提示的稀有度與裝備部位格式。 */
  protected gearMeta(gear: GearInstance): string {
    return gearMetaText(gear, key => this.i18n.t(key), undefined, { hideTier: true });
  }

  /** 顯示基礎攻防，與副標分行。 */
  protected readonly baseStatsText = gearBaseStatsSummary;

  staticBonuses(gear: GearInstance): readonly string[] {
    const def = getEquipmentById(gear.itemId);
    return def ? def.bonuses.map((b) => b.text) : [];
  }

  /** 整理裝備本身的屬性。 */
  /**
   * 背包格子的完整裝備提示：與角色視窗裝備欄共用同一份建構器，
   * 內容包含品質、部位、GS、屬性、裝備效果與插槽。
   */
  gearTooltip(gear: GearInstance): QualityTooltipContent {
    return buildGearTooltip(gear, this.currentJob(), this.manifestService.manifest(),
      (key, args) => this.i18n.t(key, args), this.i18n.locale());
  }

  /** 目前職業是否能穿戴。背包格子用它決定是否蓋上禁止圖示。 */
  protected usable(gear: GearInstance): boolean {
    return canJobEquipItem(this.currentJob(), gear.itemId);
  }

  /** 回傳背包明細與提示共用的孔位圖示及 GS 標籤。 */
  protected gearDetail(gear: GearInstance) {
    return buildGearDetailFooter(gear, this.scoreOf(gear), this.manifestService.manifest(),
      (key, args) => this.i18n.t(key, args), this.i18n.locale());
  }

  affixLines(gear: GearInstance) {
    return buildKeyedGearAffixLines(gear, (key, args) => this.i18n.t(key, args),
      (id) => getSkill(id) ? `skill.${localeKeySegment(id)}.name` : id);
  }

  /** 在倉庫明細沿用裝備提示的屬性標記。 */
  readonly affixLineText = formatGearAffixLine;

  filledCards(gear: GearInstance): number {
    return gear.cards.filter((c) => c !== null).length;
  }

  maxCards(gear: GearInstance): number {
    return getCardSlotCount(gear.itemId, gear.quality ?? 0, gear);
  }

  isStarter(itemId: number): boolean {
    return !!getEquipmentById(itemId)?.starter;
  }

  sellPrice(gear: GearInstance): number {
    return computeGearSellPrice(gear);
  }
}
