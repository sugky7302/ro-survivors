import type { AccountStash, GearInstance } from './account-stash';
import { FESTIVAL_FRAGMENT_IDS, INVENTORY_CATEGORIES, INVENTORY_SORT_OPTIONS, ORE_IDS } from './data/inventory-options.data';

export type InventoryCategory = (typeof INVENTORY_CATEGORIES)[number]['id'];
export type InventorySortKey = (typeof INVENTORY_SORT_OPTIONS)[number]['id'];
export interface InventoryFilterState {
  readonly category: InventoryCategory;
  readonly sortBy: InventorySortKey;
  readonly tier: number | null;
  readonly onlyForCurrentJob: boolean;
  readonly onlyNew: boolean;
}

export interface InventoryMetadata {
  readonly slot: string;
  readonly tier: number;
  readonly score: number;
  readonly usable: boolean;
}

export type InventoryQueryResult =
  | { readonly kind: 'gear'; readonly items: readonly GearInstance[] }
  | { readonly kind: 'materials'; readonly items: readonly { readonly itemId: number; readonly count: number }[] };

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
    if (!metadata || (slots && !slots.includes(metadata.slot)) ||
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
