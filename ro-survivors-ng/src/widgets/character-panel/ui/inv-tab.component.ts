/**
 * 角色面板 — 背包分頁（#cp-tab-inv）。
 * 使用 entities/account-stash 的 filterAndSortInventory 與分類／排序常數，提供篩選、檢視、穿戴、保護、拆卡與販賣操作。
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
import {
  INVENTORY_CATEGORIES,
  INVENTORY_SORT_OPTIONS,
  filterAndSortInventory,
  type AccountStash,
  type GearInstance,
  type InventoryCategory,
  type InventorySortKey,
} from '@entities/account-stash';
import type { Character } from '@entities/character';
import {
  computeRefinedBaseStats,
  formatKeyedGearName,
  getCardSlotCount,
  getEffectiveItemTier,
  getEquipmentById,
  getRarityByIndex,
} from '@entities/item';
import { AssetManifestService, resolveManifestItemIconUrl } from '@shared/lib/assets';
import { localeKeySegment, TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { RoButtonDirective, RoQualityTooltipDirective } from '@shared/ui';
import {
  canJobEquipItem,
  computeGearInstanceScore,
  computeGearSellPrice,
  findOtherHolderName,
} from '../model/character-panel.rules';
import { buildKeyedGearAffixLines } from '@entities/item';
import { getSkill } from '@entities/skill';

@Component({
  selector: 'ro-inv-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoButtonDirective, RoQualityTooltipDirective, TranslatePipe],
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
                  [roQualityTooltip]="{ title: displayName(gear), quality: gear.quality ?? 0 }"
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

      <div class="inv-box browse-detail">
        @if (selectedGear(); as gear) {
          <div class="detail-head">
            <b [class]="rarityCls(gear)">{{ displayName(gear) }}</b>
            <span class="gs-pill">GS {{ scoreOf(gear) }}</span>
          </div>
          <div class="detail-meta">
            <span class="quality-name" [attr.data-quality]="tierOf(gear) - 1">Tier {{ tierOf(gear) }}</span> · {{ baseStatsText(gear) }}
          </div>
          @if (affixLines(gear); as lines) {
            <ul class="bonus-list">
              @for (line of lines; track $index) {
                <li [class.star]="line.starred">{{ line.starred ? '★ ' : '' }}{{ line.text }}</li>
              }
            </ul>
          }
          <div class="detail-meta">
            {{ 'character.tabs.cards' | translate }}: {{ filledCards(gear) }}/{{ maxCards(gear) }}
          </div>
          <div class="detail-actions">
            <button
              type="button"
              roButton
              size="small"
              variant="primary"
              [disabled]="!canEquipSelected() || !!holderOf(gear.uid)"
              (click)="equipItem.emit(gear.uid)"
            >
              {{ 'equipment.actions.equip' | translate }}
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
          </div>
        } @else {
          <div class="empty-note">{{ 'character.inventory.selectItemHint' | translate }}</div>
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

    .inv-box {
      padding: 10px;
      border-radius: 12px;
      background: #fff;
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
      background: var(--ro-blue-2);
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
      box-shadow: inset 0 0 0 1px var(--quality-border);
      background: var(--quality-tint);
    }

    .grid-cell img {
      width: 28px;
      height: 28px;
      image-rendering: pixelated;
    }

    .grid-cell.sel {
      border-color: var(--ro-blue-2);
      box-shadow: 0 0 0 2px rgba(58, 91, 180, 0.3);
      background: #edf3ff;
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
      background: rgba(255, 255, 255, 0.85);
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
      background: rgba(255, 255, 255, 0.85);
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

    .gs-pill {
      font-size: var(--fs-xs);
      font-weight: 900;
      padding: 1px 7px;
      border-radius: 999px;
      background: var(--ro-panel-2);
    }

    .detail-meta {
      font-size: var(--fs-xs);
      color: var(--ro-muted);
    }

    .bonus-list {
      margin: 0;
      padding-left: 16px;
      font-size: var(--fs-xs);
      color: var(--ro-text);
    }

    .bonus-list li.star {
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

  readonly character = input.required<Character>();
  readonly stash = input.required<AccountStash>();
  readonly otherCharacters = input<
    readonly {
      readonly id: string;
      readonly name: string;
      readonly equipped: Readonly<Record<string, string>>;
    }[]
  >([]);

  readonly equipItem = output<string>();
  readonly toggleProtect = output<{ readonly uid: string; readonly safe: boolean }>();
  readonly stripCards = output<string>();
  readonly openSocketCards = output<string>();
  readonly sellItem = output<string>();
  readonly readGear = output<string>();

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

  isEquippedByCurrent(uid: string): boolean {
    return Object.values(this.character().equipped).includes(uid);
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

  tierOf(gear: GearInstance): number {
    return getEffectiveItemTier(gear, 1);
  }

  baseStatsText(gear: GearInstance): string {
    const s = computeRefinedBaseStats(gear);
    const parts: string[] = [];
    if (s.atk > 0) parts.push(`ATK ${s.atk}`);
    if (s.matk > 0) parts.push(`MATK ${s.matk}`);
    if (s.def > 0) parts.push(`DEF ${Math.round(s.def)}`);
    return parts.join(' · ') || '—';
  }

  staticBonuses(gear: GearInstance): readonly string[] {
    const def = getEquipmentById(gear.itemId);
    return def ? def.bonuses.map((b) => b.text) : [];
  }

  affixLines(gear: GearInstance) {
    return buildKeyedGearAffixLines(gear, (key, args) => this.i18n.t(key, args),
      (id) => getSkill(id) ? `skill.${localeKeySegment(id)}.name` : id);
  }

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
