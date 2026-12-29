/**
 * 角色面板 — 背包分頁（#cp-tab-inv）。
 * 使用 @game/inventory 的 filterAndSortInventory 與分類／排序常數，提供篩選、檢視、穿戴、保護、拆卡與販賣操作。
 */

import {
  ChangeDetectionStrategy,
  ViewEncapsulation,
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
  formatKeyedGearName, translateItemAssetName, gearBaseStatsSummary, gearMetaText, buildKeyedGearAffixLines, formatGearAffixLine,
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
import { getJob } from '@game/jobs';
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
          <h2>{{ 'character.inventory.heading' | translate }} <span class="inv-count">{{ queryResult().items.length }}</span></h2>
          <div class="inv-filters">
            <label>
              <input type="checkbox" #mine [checked]="onlyCurrentJob()"
                (change)="onlyCurrentJob.set(mine.checked); tierFilter.set(null)" />
              {{ 'character.inventory.onlyMyJob' | translate }}
            </label>
            @if (category() !== 'mats') {
              <div class="inv-sort">
                <label>
                  <input type="checkbox" #onlyUnread [disabled]="newGearCount() === 0" [checked]="onlyNew() && newGearCount() > 0"
                    (change)="onlyNew.set(onlyUnread.checked)" />
                  {{ 'character.inventory.onlyNew' | translate }} <small>{{ newGearCount() }}</small>
                </label>
              </div>
            }
          </div>
        </div>
        <div class="inv-categories">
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
        </div>

        @if (category() !== 'mats') {
          <div class="inv-controls">
            <div class="inv-sort">
              <span>{{ 'character.inventory.sortLabel' | translate }}</span>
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
            </div>
            @if (availableTiers().length > 1) {
              <select class="inv-tier" #tier [attr.aria-label]="'character.inventory.sort.tier' | translate"
                (change)="tierFilter.set(tier.value ? +tier.value : null)">
                <option value="" [selected]="effectiveTier() === null">{{ 'character.inventory.allTiers' | translate }}</option>
                @for (t of availableTiers(); track t) {
                  <option [value]="t" [selected]="effectiveTier() === t">T{{ t }}</option>
                }
              </select>
            }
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
            <div class="inv-bottom">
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
              <ro-item-pages [index]="pager.index()" [count]="pager.pages()"
                (pageChange)="pager.index.set($event); selectedUid.set(null); grid.scrollTop = 0" />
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
          @let detail = gearDetail(gear);
          @let discard = discardCheck(gear);
          <div class="detail-head">
            <ro-gear-icon [itemId]="gear.itemId" [quality]="gear.quality" size="large" />
            <div>
              <h2 class="quality-name" [attr.data-quality]="gear.quality ?? 0">{{ displayName(gear) }}</h2>
              <div class="detail-meta gear-meta">{{ gearMeta(gear) }}</div>
            </div>
            <span class="detail-tags">
              @if (discard.reason; as reason) {
                <span class="inv-count discard-tag" data-discard-reason>
                  {{ ('character.inventory.discardTag.' + reason) | translate }}
                </span>
              }
              <span class="detail-badge inv-count">{{ detail.badge }}</span>
            </span>
          </div>
          <h3>{{ 'character.inventory.attributes' | translate }}</h3>
          <div class="inv-stats">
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
          </div>
          @if (detail.rows.length) {
            <div class="inv-slot-heading">
              <h3>{{ 'character.inventory.sockets' | translate }}
                <span class="inv-count">{{ filledCards(gear) }} / {{ detail.rows.length }}</span>
              </h3>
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
            </div>
            <ro-detail-footer [details]="{ rows: detail.rows }" />
          }
          <div class="inv-slot-heading">
            <small>{{ jobNames(gear) }}</small>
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
          </div>
          <div class="detail-actions">
            @if (conversionFor(gear) && !holderOf(gear.uid)) {
              <button type="button" roButton size="small" data-open-conversion (click)="openConversion(gear)">
                {{ 'equipment.forge.convert' | translate }}
              </button>
            }
            <div class="equip-actions">
              @if (isEquippedByCurrent(gear.uid)) {
                <button type="button" roButton size="small" variant="primary" data-gear-primary
                  (click)="unequipItem.emit(gear.uid)">{{ 'equipment.actions.unequip' | translate }}</button>
              } @else {
                @for (target of equipTargets(); track target.slotId) {
                  <button type="button" roButton size="small" variant="primary" data-gear-primary
                    [attr.data-equip-slot]="target.slotId" (click)="equipItem.emit({ uid: gear.uid, slotId: target.slotId })">
                    <span>
                      {{ 'equipment.actions.equip' | translate }}
                      @if (equipTargets().length > 1) {
                        · {{ ('character.inventory.browse.' + target.slotId) | translate }}
                      }
                    </span>
                    @if (equipTargets().length > 1) {
                      <small class="replacement">{{ target.current
                        ? ('character.inventory.browse.replace' | translate: { name: displayName(target.current) })
                        : ('character.inventory.browse.empty' | translate) }}</small>
                    }
                  </button>
                } @empty {
                  <button type="button" roButton size="small" disabled>{{ 'equipment.actions.equip' | translate }}</button>
                }
              }
            </div>
            <div class="management-actions">
              <button
                type="button"
                roButton
                size="small"
                [attr.aria-pressed]="!!gear.safe"
                (click)="toggleProtect.emit({ uid: gear.uid, safe: !gear.safe })"
              >
                {{ 'character.inventory.protect' | translate }}
              </button>
              <button
                type="button"
                roButton
                size="small"
                data-discard
                [disabled]="!discard.canDiscard"
                (click)="openDiscard(gear)"
              >
                {{ 'equipment.discard.action' | translate }}
              </button>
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
            </div>
          </div>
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
  encapsulation: ViewEncapsulation.None,
  styles: `
    ro-inv-tab {
      display: block;
      height: 100%;
      color: var(--ro-text);
      font-size: 14px;
      line-height: 1.4;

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
        grid-template-columns: minmax(0, 59fr) minmax(0, 41fr);
        min-height: 100%;
      }

      .inv-box {
        display: flex;
        flex-direction: column;
        min-width: 0;
        gap: 10px;
        padding: 16px 20px;
        overflow-wrap: anywhere;
      }

      .inv-main { border-inline-end: 1px solid var(--ro-line); }
      .browse-detail { padding-inline: 22px; gap: 12px; background: transparent; }
      h2, h3 { margin: 0; font-size: 18px; }
      h3 { font-size: 15px; }
      small, .detail-meta, .inv-sort > span { color: var(--ro-muted); font-size: 13px; }

      .box-title, .inv-controls, .inv-bottom, .inv-slot-heading, .sock-remove-bar,
      .inv-filters, .inv-categories, .inv-sort, .bulk-controls {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        align-items: center;
      }

      .box-title, .inv-controls, .inv-bottom, .inv-slot-heading, .sock-remove-bar {
        justify-content: space-between;
      }

      .inv-count {
        display: inline-block;
        white-space: nowrap;
        font-size: 13px;
        font-weight: 700;
        padding: 2px 8px;
        border-radius: 9px;
        background: var(--ro-selected);
        color: var(--ro-blue-2);
        vertical-align: middle;
      }

      .inv-filters { gap: 16px; }
      .inv-filters label { cursor: pointer; color: var(--ro-muted); }
      .inv-filters label:has(:checked), .inv-filters small { color: var(--ro-blue-2); }
      .inv-filters input { margin: 0 4px 0 0; accent-color: var(--ro-blue-fill); }
      .inv-categories, .inv-sort { gap: 5px; }
      .pill-btn, .inv-tier {
        min-height: 30px;
        border: 1px solid var(--ro-line);
        border-radius: 18px;
        padding: 0 8px;
        font: inherit;
        font-size: 13px;
        font-weight: 600;
        color: var(--ro-text);
        background: var(--ro-panel-2);
        cursor: pointer;
      }

      .pill-btn small { color: inherit; }
      .pill-btn:disabled, .gear-cell:disabled { opacity: .55; cursor: default; }
      .pill-btn:enabled:hover, .gear-cell:enabled:hover { border-color: var(--ro-blue-1); }
      .pill-btn.active, .detail-actions [aria-pressed="true"], .sock-remove-bar button {
        background: linear-gradient(var(--ro-blue-1), var(--ro-blue-fill));
        border-color: var(--ro-blue-fill);
        color: white;
        text-shadow: 0 1px 1px #284989;
      }

      .inv-tier, .inv-bottom button, .detail-actions button, .sock-heading button, .sock-remove-bar button {
        min-height: 34px;
        border-radius: 10px;
        padding: 0 15px;
        font-size: 14px;
      }

      .inv-tier, .inv-bottom button, .detail-actions button:not(.primary, [aria-pressed="true"]), .sock-heading button {
        border: 1px solid light-dark(#a8bce5, var(--ro-border));
        background: linear-gradient(var(--ro-surface), var(--ro-panel-2));
        color: var(--ro-text);
        text-shadow: none;
      }

      .inv-bottom [data-bulk-mode="discard"], .detail-actions button[data-discard] {
        color: var(--danger);
      }

      .item-grid {
        display: grid;
        grid-template-columns: repeat(8, minmax(0, 1fr));
        gap: 6px;
        margin-top: 2px;
      }

      .grid-cell {
        position: relative;
        display: grid;
        place-items: center;
        height: 49px;
        padding: 0;
        border: 1px solid light-dark(#bdcce7, var(--ro-slot-border));
        border-radius: 10px;
        background: linear-gradient(150deg, var(--ro-surface), var(--ro-panel-2));
        cursor: pointer;
      }

      .grid-cell.sel {
        border-color: var(--ro-blue-2);
        background: var(--ro-selected);
        box-shadow: inset 0 0 0 2px var(--ro-surface);
      }

      .gear-cell ro-gear-icon {
        --gear-icon-size: 100%;
        background: none;
        border: 0;
        box-shadow: none;
      }

      .mat-cell > img {
        width: 28px;
        height: 28px;
        image-rendering: pixelated;
      }

      .gear-cell ro-gear-icon .blocked {
        inline-size: 24px;
        block-size: 24px;
        border-width: 2px;
        inset: auto 3px 3px auto;
      }

      .gear-cell ro-gear-icon .fresh { top: 5px; right: 5px; }
      .gear-cell ro-gear-icon:has(.locked) .fresh { right: 16px; }
      .gear-cell[aria-pressed=true]::after { content: '✓'; position: absolute; top: 0; left: 0; background: #245896; color: white; }
      .mat-cell .badge {
        position: absolute;
        right: 2px;
        bottom: 1px;
        padding-inline: 2px;
        border-radius: 3px;
        background: #151b25e8;
        box-shadow: 0 0 0 1px #ffffffa6;
        color: #fff;
        font-size: 10px;
        font-weight: 900;
        line-height: 1.2;
      }
      .inv-bottom { margin-top: auto; padding-top: 3px; }
      .bulk-list { max-height: 24vh; overflow: auto; }
      .muted-empty { grid-column: 1 / -1; text-align: center; }
      .detail-head, .browse-detail .sock-gear-head {
        display: flex;
        gap: 12px;
        align-items: center;
        margin: 0;
        padding-bottom: 12px;
        border-bottom: 1px solid var(--ro-line);
      }

      .detail-head { flex-wrap: wrap; }
      .detail-head > div { flex: 1 1 120px; min-width: 0; }
      .sock-gear-head > div { flex: 1; min-width: 0; }
      .detail-tags {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        margin-inline-start: auto;
        max-width: 100%;
      }

      .discard-tag {
        min-width: 0;
        white-space: normal;
        overflow-wrap: anywhere;
        text-align: center;
        color: light-dark(#a82230, #ffd4d8);
        background: light-dark(#ffe3e6, #632631);
        box-shadow: inset 0 0 0 1px light-dark(#efb0b7, #a54958);
      }
      .detail-head ro-gear-icon, .sock-gear-head ro-gear-icon {
        --gear-icon-size: 52px;
        border-radius: 11px;
        background: var(--ro-slot);
        border-color: var(--ro-slot-border);
      }

      .inv-stats, .sock-remove-bar {
        padding: 12px;
        border-radius: 11px;
        background: var(--ro-panel);
        border: 1px solid var(--ro-line);
      }

      .inv-stats:empty { display: none; }
      .base-stats, .bonus-list { color: var(--ro-text); font-size: 14px; }
      .bonus-list { margin: 0; padding: 0; list-style: none; }
      .bonus-list li.accent { color: var(--ro-blue-3); font-weight: 700; }
      .inv-slot-heading button {
        padding: 2px;
        border: none;
        background: none;
        color: var(--ro-blue-2);
        box-shadow: none;
        font-size: 14px;
      }

      [data-open-card-socket]::after, .sock-cand::after { content: ' ›'; color: var(--ro-blue-2); }
      .detail-actions {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: 8px;
        margin-top: auto;
        border-top: 1px solid var(--ro-line);
        padding-top: 12px;
      }

      .equip-actions, .management-actions {
        display: grid;
        grid-auto-flow: column;
        grid-auto-columns: minmax(0, 1fr);
        gap: 8px;
      }

      .detail-actions button.ro-btn.small {
        margin: 0;
        min-width: 0;
        padding: 5px 6px;
        white-space: normal;
        overflow-wrap: anywhere;
        flex-direction: column;
        gap: 2px;
      }

      .detail-actions .replacement { color: inherit; font-weight: 400; font-size: 12px; }
      .browse-detail ro-card-socket-panel { display: flex; flex-direction: column; gap: 12px; }
      .browse-detail .sock-heading, .browse-detail .sock-remove-bar { margin: 0; }
      .browse-detail .sock-heading h2, .sock-gear-head b { font-size: 18px; }
      .browse-detail ro-card-socket-panel small { display: block; }
      .browse-detail .detail-rows, .browse-detail .sock-row {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(145px, 100%), 1fr));
        gap: 8px;
        margin: 0;
      }

      .browse-detail .slot-row {
        min-height: 58px;
        padding: 8px;
        border-radius: 11px;
        border: 1px solid var(--ro-line);
        background: linear-gradient(var(--ro-surface), var(--ro-panel-2));
        font-size: 13px;
        box-shadow: none;
        flex-wrap: wrap;
      }

      .browse-detail .slot-row[aria-pressed="true"] { background: var(--ro-selected); }
      .browse-detail .slot-row .card, .browse-detail .slot-row .card img {
        width: 28px;
        height: 35px;
        border-radius: 4px;
        object-fit: cover;
      }

      .browse-detail .slot-label { white-space: pre-line; }
      .browse-detail .slot-row .slot-bonus { max-width: 100%; font-size: 12px; }
      .browse-detail .sock-candidates { gap: 6px; }
      .browse-detail .sock-cand {
        flex-wrap: nowrap;
        gap: 10px;
        min-height: 58px;
        padding: 7px 12px;
        border-radius: 11px;
        font-size: 14px;
        background: var(--ro-surface);
      }

      .sock-cand img { width: 32px; height: 40px; border-radius: 4px; object-fit: cover; }
      .candidate-copy { min-width: 0; flex: 1; }
      .candidate-copy small { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: 400; }
      .sock-cand .muted-small { white-space: nowrap; font-size: 12px; }
      /* 清單與詳情各自捲動，避免多孔裝備或長詞綴把批量操作推到畫面外。 */
      @media (min-width: 881px) and (min-height: 531px) {
        .browse-layout { height: 100%; grid-template-rows: minmax(0, 1fr); }
        .inv-box { overflow-y: auto; min-height: 0; scroll-padding-bottom: 68px; }
        .inv-box > * { flex-shrink: 0; }
        /* 多目標或轉換預覽可能佔用多行，隨詳情捲動以免遮住卡槽。 */
        .inv-bottom, .detail-actions:where(:not(:has([data-open-conversion], .equip-actions > :nth-child(2)))) {
          position: sticky;
          bottom: -16px;
          padding-block: 10px 16px;
          margin-bottom: -16px;
          background: var(--ro-panel);
          z-index: 1;
        }
      }

      @media (max-height: 680px) {
        .browse-detail .detail-actions { position: static; margin-bottom: 0; padding-bottom: 0; }
      }

      @media (max-width: 880px) {
        .browse-layout { grid-template-columns: minmax(0, 1fr); }
        .inv-box { padding: 12px; border: none; }
        .inv-main { border-bottom: 1px solid var(--ro-line); }
        .item-grid { grid-template-columns: repeat(auto-fill, minmax(45px, 1fr)); max-height: 324px; overflow: auto; }
      }
    }

    /* 提示由角色視窗的浮層承載，只在背包開啟時套用。 */
    ro-character-panel:has(ro-inv-tab) .panel-overlays .tooltip.detail-tooltip {
      width: min(276px, calc(100vw - 16px));
      padding: 13px 15px;
      border-radius: 12px;
      font-size: 13px;
      box-shadow: 0 7px 20px #29377330;

      .tooltip-title { font-size: 15px; }
      .tooltip-lines, .tooltip-footer { border-top: 1px solid var(--ro-line); padding-top: 9px; }
      .tooltip-lines li + li { margin-top: 5px; }
      .tooltip-heading small { font-size: 12px; }
      .tooltip-footer .slot-row { font-size: 12px; border: 0; background: none; box-shadow: none; padding: 2px 0; }
      .tooltip-footer .slot-bonus { max-inline-size: 60%; }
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

  /** 裝備僅限特定職業時，列出可用職業供玩家比較。 */
  protected jobNames(gear: GearInstance): string {
    const jobs = getEquipmentById(gear.itemId)?.jobs;
    if (!jobs?.length) return '';
    const names = jobs.map(job => this.i18n.t(getJob(job)?.nameKey ?? job));
    return this.i18n.t('character.inventory.jobs') + '　' + names.join(' · ');
  }

  /** 顯示基礎攻防，與副標分行。 */
  protected readonly baseStatsText = gearBaseStatsSummary;

  staticBonuses(gear: GearInstance): readonly string[] {
    const def = getEquipmentById(gear.itemId);
    return def ? def.bonuses.map((b) => b.text) : [];
  }

  /**
   * 背包格子的完整裝備提示：與角色視窗裝備欄共用同一份建構器，
   * 內容包含品質、部位、GS、屬性、裝備效果與插槽。
   */
  gearTooltip(gear: GearInstance): QualityTooltipContent {
    const tip = buildGearTooltip(gear, this.currentJob(), this.manifestService.manifest(),
      (key, args) => this.i18n.t(key, args), this.i18n.locale());
    const jobs = this.jobNames(gear);
    if (!jobs) return tip;
    return { ...tip, body: { ...tip.body, note: [tip.body?.note, jobs].filter(Boolean).join(' · ') } };
  }

  /** 目前職業是否能穿戴。背包格子用它決定是否蓋上禁止圖示。 */
  protected usable(gear: GearInstance): boolean {
    return canJobEquipItem(this.currentJob(), gear.itemId);
  }

  /** 回傳背包明細與提示共用的孔位圖示及 GS 標籤。 */
  protected gearDetail(gear: GearInstance) {
    const detail = buildGearDetailFooter(gear, this.scoreOf(gear), this.manifestService.manifest(),
      (key, args) => this.i18n.t(key, args), this.i18n.locale());
    return {
      ...detail,
      rows: detail.rows.map((row, index) => ({
        ...row, label: this.i18n.t('character.inventory.slot', { n: index + 1 }) + '\n' + row.label,
      })),
    };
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
