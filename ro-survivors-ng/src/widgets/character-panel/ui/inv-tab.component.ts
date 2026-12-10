/**
 * 角色面板 — 背包分頁（#cp-tab-inv）。
 * 使用 entities/account-stash 的 filterAndSortInventory 與分類／排序常數，提供篩選、檢視、穿戴、保護、拆卡與販賣操作。
 */

import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
  ElementRef,
  type TemplateRef,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import {
  INVENTORY_CATEGORIES,
  INVENTORY_SORT_OPTIONS,
  checkGearDiscard,
  filterAndSortInventory,
  gearWearer,
  type AccountStash,
  type GearInstance,
  type InventoryCategory,
  type InventorySortKey,
} from '@entities/account-stash';
import type { Character } from '@entities/character';
import {
  canConfirmForgeConversion,
  confirmForgeConversion,
  forgeAffixAt,
  type ForgeQuality,
  type ForgeRoll,
  type ForgeConversionPreview,
  FORGE_QUALITIES,
  formatKeyedGearName,
  getCardSlotCount,
  getEffectiveItemTier,
  getEquipmentById,
  getRarityByIndex,
  gearBaseStatsSummary,
  gearMetaText,
  gearTooltipContent,
  EquipmentSlotId,
} from '@entities/item';
import { AssetManifestService, resolveManifestItemIconUrl } from '@shared/lib/assets';
import { localeKeySegment, TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { DetailFooterComponent, RoButtonDirective, RoQualityTooltipDirective, RoWindowComponent } from '@shared/ui';
import {
  canJobEquipItem,
  characterForgePreview,
  convertCharacterGear,
  computeGearInstanceScore,
  computeGearSellPrice,
  findOtherHolderName,
} from '../model/character-panel.rules';
import { buildKeyedGearAffixLines, formatGearAffixLine } from '@entities/item';
import { buildGearDetailFooter } from '../model/gear-detail-footer';
import type { QualityTooltipContent } from '@shared/ui';
import { getSkill } from '@entities/skill';

/** 呈現背包清單與所選裝備。裝備操作依該實例的 UID 執行。 */
@Component({
  selector: 'ro-inv-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoWindowComponent, RoButtonDirective, RoQualityTooltipDirective, NgTemplateOutlet, TranslatePipe, DetailFooterComponent],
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
              (click)="category.set(cat.id)"
            >
              {{ ('character.inventory.category.' + cat.id) | translate }} <small>{{ categoryCounts()[cat.id] }}</small>
            </button>
          }
          <label>
            <input type="checkbox" #mine [checked]="onlyCurrentJob()"
              (change)="onlyCurrentJob.set(mine.checked); tierFilter.set(null)" />
            {{ 'character.inventory.onlyMyJob' | translate }}
          </label>
        </div>

        @if (category() !== 'mats') {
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
                  [class.active]="tierFilter() === t"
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
                <div class="grid-cell mat-cell">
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
            <div class="item-grid">
              @for (gear of res.items; track gear.uid) {
                <button
                  type="button"
                  class="grid-cell"
                  [class.sel]="selectedUid() === gear.uid"
                  [class.equipped]="isEquippedByCurrent(gear.uid)"
                  [attr.data-uid]="gear.uid"
                  [attr.data-quality]="gear.quality ?? 0"
                  [attr.aria-label]="displayName(gear)"
                  [roQualityTooltip]="gearTooltip(gear)"
                  (click)="selectedUid.set(gear.uid); readGear.emit(gear.uid)"
                >
                  @if (itemIcon(gear.itemId); as url) {
                    <img [src]="url" alt="" />
                  } @else {
                    <span>#{{ gear.itemId }}</span>
                  }
                  @if (isEquippedByCurrent(gear.uid)) {
                    <span class="eq-tag" aria-hidden="true">E</span>
                  }
                  @if (gear.refine) {
                    <span class="refine-tag">+{{ gear.refine }}</span>
                  }
                  @if (gear.safe) {
                    <span class="lock-tag" aria-hidden="true">🔒</span>
                  }
                  @if (gear.isNew) {
                    <span class="new-dot" aria-hidden="true"></span>
                  }
                </button>
              } @empty {
                <div class="muted-empty">—</div>
              }
            </div>
          }
        }
      </div>

      <div class="inv-box browse-detail quality-card">
        @if (socketPanel(); as panel) {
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
                  <li [class.accent]="line.source === 'fixed' || line.source === 'rune-word'">{{ affixLineText(line) }}</li>
                }
              </ul>
            }
          }
          <ro-detail-footer [details]="gearDetail(gear)">
            <div class="detail-actions">
              @if (conversionFor(gear) && !holderOf(gear.uid)) {
                <button type="button" roButton size="small" data-open-conversion (click)="openConversion(gear)">
                  {{ 'equipment.forge.convert' | translate }}
                </button>
              }
              @let worn = isEquippedByCurrent(gear.uid);
              <button
                type="button"
                roButton
                size="small"
                variant="primary"
                data-gear-primary
                [disabled]="!worn && (!canEquipSelected() || !!holderOf(gear.uid))"
                (click)="worn ? unequipItem.emit(gear.uid) : equipItem.emit(gear.uid)"
              >
                {{ (worn ? 'equipment.actions.unequip' : 'equipment.actions.equip') | translate }}
              </button>
              <button
                type="button"
                roButton
                size="small"
                (click)="toggleProtect.emit({ uid: gear.uid, safe: !gear.safe })"
              >
                {{ 'character.inventory.protect' | translate }}
              </button>
              @if (filledCards(gear) > 0) {
                <button
                  type="button"
                  roButton
                  size="small"
                  (click)="stripCards.emit(gear.uid)"
                >
                  {{ 'card.socket.remove' | translate }}
                </button>
              }
              @if (maxCards(gear) > 0) {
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
              <p class="discard-reason" data-discard-reason>{{ reason | translate }}</p>
            }
          </ro-detail-footer>
        } @else {
          <div class="empty-note">{{ 'character.inventory.selectItemHint' | translate }}</div>
        }
      </div>
    </div>
    <dialog #discardDialog class="discard-dialog" aria-labelledby="discard-heading" (close)="closeDiscard()">
      @if (discardTarget(); as gear) {
        <ro-window [windowTitle]="'equipment.discard.title' | translate" [closable]="true"
          [closeLabel]="'equipment.discard.cancel' | translate" (closed)="closeDiscard()">
          <h1 id="discard-heading" class="discard-heading">{{ displayName(gear) }}</h1>
          <div class="discard-item">
            @if (itemIcon(gear.itemId); as url) {
              <img class="discard-icon" [src]="url" alt="" />
            }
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
    .discard-dialog {
      width: min(570px, calc(100vw - 24px));
      padding: 0;
      border: 0;
      color: var(--ro-text);
      background: transparent;
    }

    .conversion-dialog:modal,
    .discard-dialog:modal {
      overscroll-behavior: contain;
    }

    .conversion-dialog::backdrop,
    .discard-dialog::backdrop {
      overflow: hidden;
      overscroll-behavior: contain;
      background: rgb(15 20 40 / 0.56);
    }

    .conversion-dialog h1,
    .discard-dialog h1 {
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

    .grid-cell[data-quality] {
      border-color: var(--quality-border);
      box-shadow: inset 0 0 8px var(--quality-glow);
      background: var(--quality-bg);
    }

    .grid-cell img {
      width: 28px;
      height: 28px;
      image-rendering: pixelated;
    }

    .grid-cell.sel {
      border-color: var(--ro-blue-2);
      box-shadow: 0 0 0 2px rgba(58, 91, 180, 0.3);
      background: light-dark(#edf3ff, var(--ro-surface));
    }

    .grid-cell.equipped {
      border-color: var(--ro-green);
    }

    .refine-tag {
      position: absolute;
      left: 2px;
      top: 1px;
      font-size: 9px;
      font-weight: 900;
      color: var(--ro-blue-3);
      background: light-dark(rgba(255, 255, 255, 0.85), color-mix(in srgb, var(--ro-surface) 85%, transparent));
      padding: 0 3px;
      border-radius: 4px;
    }

    .lock-tag {
      position: absolute;
      right: 1px;
      bottom: 1px;
      font-size: 10px;
    }

    .badge {
      position: absolute;
      right: 2px;
      bottom: 1px;
      font-size: 10px;
      font-weight: 900;
      color: var(--ro-blue-3);
    }

    .new-dot {
      position: absolute;
      right: 3px;
      top: 3px;
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--ro-red);
    }

    .eq-tag {
      position: absolute;
      left: 2px;
      bottom: 1px;
      font-size: 9px;
      font-weight: 900;
      color: var(--ro-green);
      background: light-dark(rgba(255, 255, 255, 0.85), color-mix(in srgb, var(--ro-surface) 85%, transparent));
      padding: 0 3px;
      border-radius: 4px;
    }

    .empty-note {
      color: var(--ro-muted);
      font-size: var(--fs-sm);
      padding: 4px;
    }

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

  readonly equipItem = output<string>();
  /** 送出目前角色要卸下的裝備 UID。 */
  readonly unequipItem = output<string>();
  readonly toggleProtect = output<{ readonly uid: string; readonly safe: boolean }>();
  readonly stripCards = output<string>();
  readonly openSocketCards = output<string>();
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
          usable: canJobEquipItem(char.job, gear.itemId),
      }] as const] : [];
    }));
  });

  private query(category: InventoryCategory, tier: number | null, onlyNew: boolean, sortBy: InventorySortKey = 'new') {
    const metadata = this.inventoryMetadata();
    return filterAndSortInventory(
      this.stash(), this.character().id,
      { category, tier, onlyNew, sortBy, onlyForCurrentJob: this.onlyCurrentJob() },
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
    this.query(this.category(), this.effectiveTier(), this.filterNewGear(), this.sortBy()),
  );

  readonly selectedGear = computed<GearInstance | null>(() => {
    const res = this.queryResult();
    if (res.kind !== 'gear') return null;
    const uid = this.selectedUid();
    if (!uid) return null;
    return res.items.find((g) => g.uid === uid) ?? null;
  });

  readonly canEquipSelected = computed(() => {
    const gear = this.selectedGear();
    if (!gear) return false;
    return canJobEquipItem(this.character().job, gear.itemId);
  });

  itemIcon(itemId: number): string | null {
    const manifest = this.manifestService.manifest();
    return manifest ? resolveManifestItemIconUrl(manifest, itemId) : null;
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

  /** 顯示和物品格提示相同的品質、Tier 與部位。 */
  protected gearMeta(gear: GearInstance): string {
    return gearMetaText(gear, (key) => this.i18n.translate(key));
  }

  /** 顯示基礎攻防，與副標分行。 */
  protected readonly baseStatsText = gearBaseStatsSummary;

  staticBonuses(gear: GearInstance): readonly string[] {
    const def = getEquipmentById(gear.itemId);
    return def ? def.bonuses.map((b) => b.text) : [];
  }

  /** 整理裝備本身的屬性與已鑲嵌的符文效果。 */
  /**
   * 背包格子的完整裝備提示：與角色視窗裝備欄共用同一份建構器，
   * 內容包含名稱、品質、Tier、部位、GS、基礎數值、全部屬性與插槽。
   */
  gearTooltip(gear: GearInstance): QualityTooltipContent {
    return gearTooltipContent({
      gear,
      title: this.displayName(gear),
      detailFooter: this.gearDetail(gear),
    }, (key, args) => this.i18n.t(key, args));
  }

  /** 回傳背包明細與提示共用的孔位圖示及 GS 標籤。 */
  protected gearDetail(gear: GearInstance) {
    return buildGearDetailFooter(gear, this.scoreOf(gear), this.manifestService.manifest(), (key, args) => this.i18n.t(key, args));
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
