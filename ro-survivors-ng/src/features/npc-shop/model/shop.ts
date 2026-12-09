import { readForgeState } from '@entities/item';
import { removeGearSafely } from '@entities/account-stash';
import type { AccountStash, EquipmentReference, GearInstance } from '@entities/account-stash';
import { getCardById } from '@entities/card';
import {
  computeCardSellPrice,
  computeItemSellPrice,
  getEquipmentById,
  getRefineOrePrice,
} from '@entities/item';
import { getMonster } from '@entities/monster';

/** 商店的礦石列表與說明翻譯 key。 */
export const SHOP_ORES = [
  { id: 1010, label: 'equipment.1010.assetName', hintKey: 'npc.shop.ore.1010' },
  { id: 1011, label: 'equipment.1011.assetName', hintKey: 'npc.shop.ore.1011' },
  { id: 984, label: 'equipment.984.assetName', hintKey: 'npc.shop.ore.984' },
  {
    id: 985,
    label: 'equipment.985.assetName',
    hintKey: 'npc.shop.ore.985',
  },
] as const;
export type ShopOreId = (typeof SHOP_ORES)[number]['id'];

// 來源：build/main-B5fPZH1M.js 的 iq / rq，由 soul_linker-JI7_ZzFw.js 的 Ku、_f 匯出。
const excludedCards = new Set([94147, 94148]);
export const isSellableCard = (id: number): boolean =>
  Number.isSafeInteger(id) && id > 0 && !excludedCards.has(id);

export interface ShopSelection {
  readonly gear: ReadonlySet<string>;
  readonly cards: ReadonlyMap<number, number>;
}

export interface SaleQuote {
  readonly gear: readonly string[];
  readonly cards: readonly (readonly [number, number])[];
  readonly count: number;
  readonly total: number;
  readonly highRarity: number;
  readonly withJewels: number;
}

/** 檢查商店能否出售實例。玩家必須先完成該件裝備的升階選詞。 */
export function isSellableGear(
  gear: GearInstance,
  characterId: string,
  roster: readonly EquipmentReference[],
): boolean {
  return (
    !gear.safe &&
    !readForgeState(gear)?.pending &&
    (!gear.owner || gear.owner === characterId) &&
    !!getEquipmentById(gear.itemId) &&
    !roster.some(({ equipped }) => Object.values(equipped).includes(gear.uid))
  );
}

export function shopCardPrice(id: number): number {
  const card = getCardById(id);
  const monster = card && getMonster(card.monster);
  return computeCardSellPrice(card?.tier, monster?.tier);
}

export function quoteSale(
  stash: AccountStash,
  characterId: string,
  roster: readonly EquipmentReference[],
  selection: ShopSelection,
): SaleQuote {
  const gear = stash.inventory.filter(
    (entry) => selection.gear.has(entry.uid) && isSellableGear(entry, characterId, roster),
  );
  const cards = [...selection.cards].flatMap(([id, count]) => {
    const available = stash.cards[id] ?? 0;
    const selected = Number.isSafeInteger(count) ? Math.min(available, count) : 0;
    return isSellableCard(id) && selected > 0 ? [[id, selected] as const] : [];
  });
  return {
    gear: gear.map(({ uid }) => uid),
    cards,
    count: gear.length + cards.reduce((sum, [, count]) => sum + count, 0),
    total:
      gear.reduce((sum, entry) => sum + computeItemSellPrice(entry), 0) +
      cards.reduce((sum, [id, count]) => sum + shopCardPrice(id) * count, 0),
    highRarity: gear.filter(({ quality }) => (quality ?? 0) >= 3).length,
    withJewels: gear.filter(({ jewels }) => jewels?.some(Boolean)).length,
  };
}

export function sellSelection(
  stash: AccountStash,
  characterId: string,
  roster: readonly EquipmentReference[],
  selection: ShopSelection,
  expected: SaleQuote,
):
  | { readonly status: 'ok'; readonly stash: AccountStash }
  | { readonly status: 'changed'; readonly quote: SaleQuote }
  | { readonly status: 'invalid' } {
  const quote = quoteSale(stash, characterId, roster, selection);
  if (JSON.stringify(quote) !== JSON.stringify(expected)) return { status: 'changed', quote };
  const kafra = stash.kafra + quote.total;
  if (quote.count === 0 || !Number.isSafeInteger(kafra)) return { status: 'invalid' };

  let next = stash;
  for (const uid of quote.gear) {
    const removed = removeGearSafely(next, uid, characterId, roster);
    if (!removed.ok) return { status: 'invalid' };
    next = removed.stash;
  }
  const cards = { ...next.cards };
  for (const [id, count] of quote.cards) {
    cards[id] -= count;
    if (!cards[id]) delete cards[id];
  }
  return { status: 'ok', stash: { ...next, kafra, cards } };
}

export function buyShopOre(
  stash: AccountStash,
  id: ShopOreId,
  quantity: 1 | 10,
): AccountStash | null {
  if (!SHOP_ORES.some((ore) => ore.id === id) || (quantity !== 1 && quantity !== 10)) return null;
  const cost = getRefineOrePrice(id) * quantity;
  const count = (stash.materials[id] ?? 0) + quantity;
  return stash.kafra >= cost && Number.isSafeInteger(count)
    ? { ...stash, kafra: stash.kafra - cost, materials: { ...stash.materials, [id]: count } }
    : null;
}
