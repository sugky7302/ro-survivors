import type { AccountStash, GearInstance } from './account-stash';
import { FESTIVAL_FRAGMENT_IDS, INVENTORY_CATEGORIES, INVENTORY_SORT_OPTIONS, ORE_IDS } from './inventory-options.catalog';

/** 限定為倉庫設定檔中可查詢的裝備或材料分類。 */
export type InventoryCategory = (typeof INVENTORY_CATEGORIES)[number]['id'];
/** 限定為倉庫設定檔中可選用的排序方式。 */
export type InventorySortKey = (typeof INVENTORY_SORT_OPTIONS)[number]['id'];
/** 描述角色查看倉庫時的篩選條件，階級為空時接受所有階級。 */
export interface InventoryFilterState {
  readonly category: InventoryCategory;
  readonly sortBy: InventorySortKey;
  readonly tier: number | null;
  readonly onlyForCurrentJob: boolean;
  readonly onlyNew: boolean;
  readonly headSlot?: string;
}

/** 由使用端提供裝備的部位、階級、分數及目前角色能否使用的判定。 */
export interface InventoryMetadata {
  readonly slot: string;
  readonly tier: number;
  readonly score: number;
  readonly usable: boolean;
  readonly offHandWeapon?: boolean;
}

/** 依查詢分類回傳裝備實例或材料數量，兩種結果分開處理。 */
export type InventoryQueryResult =
  | { readonly kind: 'gear'; readonly items: readonly GearInstance[] }
  | { readonly kind: 'materials'; readonly items: readonly { readonly itemId: number; readonly count: number }[] };

/** 依角色歸屬篩選並排序裝備，忽略無法辨識的實例。材料按目錄順序列出正數存量。 */
export function filterAndSortInventory(
  stash: AccountStash,
  characterId: string,
  filter: InventoryFilterState,
  describeGear: (gear: GearInstance) => InventoryMetadata | undefined,
): InventoryQueryResult {
  if (filter.category === 'mats') {
    return {
      kind: 'materials',
      items: [...ORE_IDS, ...FESTIVAL_FRAGMENT_IDS]
        .map((itemId) => ({ itemId, count: stash.materials[itemId] ?? 0 }))
        .filter(({ count }) => count > 0),
    };
  }

  const slots: readonly string[] | null = INVENTORY_CATEGORIES.find(({ id }) => id === filter.category)?.slots ?? null;
  const rows = stash.inventory.flatMap((item) => {
    if ((item.owner && item.owner !== characterId) || (filter.onlyNew && !item.isNew)) return [];
    const metadata = describeGear(item);
    if (!metadata) return [];
    const offHand = filter.category === 'shield' && metadata.offHandWeapon && metadata.usable;
    if ((slots && !slots.includes(metadata.slot) && !offHand) ||
      (filter.category === 'head' && filter.headSlot && metadata.slot !== filter.headSlot) ||
      (filter.onlyForCurrentJob && !metadata.usable) || (filter.tier !== null && metadata.tier !== filter.tier)) return [];
    return [{ item, metadata }];
  });
  if (filter.sortBy === 'new') rows.reverse();
  else {
    rows.sort((left, right) => {
      const score = right.metadata.score - left.metadata.score;
      const tier = right.metadata.tier - left.metadata.tier;
      const quality = (right.item.quality ?? 0) - (left.item.quality ?? 0);
      if (filter.sortBy === 'quality') return quality || tier || score;
      if (filter.sortBy === 'tier') return tier || quality || score;
      return score;
    });
  }
  return { kind: 'gear', items: rows.map(({ item }) => item) };
}
