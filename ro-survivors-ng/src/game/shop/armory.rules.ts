/**
 * 廣場武器商（Armero）純規則：依原作 main-B5fPZH1M.js 的 `VU(a)`（@923417）、`k_` 與 `Ml = 60`（@56559）。
 * 僅允許目前角色補購自身職業（含一轉血統）與性別可裝備的新手武器，每把 60 卡普拉點數，
 * 購入後標記 owner 與 isNew 放入帳號倉庫。
 */

import { getCardById } from '../cards/card.rules';
import type { Character } from '../characters/character.types';
import { COLLECTION_EQUIPMENT_IDS } from '../equipment/collection-equipment.constants';
import { getCardSlotCount, getEquipmentById } from '../equipment/equipment.rules';
import type { EquipmentDefinition } from '../equipment/equipment.schema';
import { computeItemSellPrice } from '../equipment/sell-price';
import type { AccountStash, GearInstance } from '../inventory/account-stash';
import { GearSlotKind } from '../items/item-identifiers';
import { shopCardPrice } from './shop';
import { getJobLineage } from '../talents/talent.rules';

/** 原作 `k_`（@56559）：武器商販售的 7 把新手武器 ID 清單。 */
export const ARMORY_STARTER_WEAPON_IDS = [1101, 1601, 1701, 1501, 1201, 1301, 13101] as const;

/** 原作 `Ml = 60`（@56559）：每把新手武器的補購價格（卡普拉點數）。 */
export const ARMORY_WEAPON_PRICE = 60;

const STARTER_WEAPON_ID_SET: ReadonlySet<number> = new Set(ARMORY_STARTER_WEAPON_IDS);

export const ArmoryPurchaseError = {
  InvalidItem: 'invalid_item',
  CannotEquip: 'cannot_equip',
  InsufficientKafra: 'insufficient_kafra',
} as const;

/** 標示軍械庫拒絕購買的原因，供介面選擇提示文字。 */
export type ArmoryPurchaseError = (typeof ArmoryPurchaseError)[keyof typeof ArmoryPurchaseError];

/** 交易成功時提供完整庫存，失敗時只回報拒絕原因。 */
export type ArmoryPurchaseResult =
  | { readonly ok: true; readonly stash: AccountStash; readonly item: GearInstance }
  | { readonly ok: false; readonly reason: ArmoryPurchaseError };

const collectionCards = [4003, 4007, 4085, 4143, 4144];

/** 收藏商店對當前角色提供的商品與成交價格。 */
export interface CollectionOffer {
  readonly kind: 'gear' | 'card';
  readonly id: number;
  readonly price: number;
}

/** 建立新裝備識別碼。 */
function makeStarterWeaponUid(): string {
  return `arm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** 檢查角色是否可裝備指定新手武器（對應原作 `Ao(e, Ae[l])`：職業血統與性別檢查）。 */
export function canCharacterEquipStarterWeapon(
  character: Pick<Character, 'job' | 'promotion' | 'look'>,
  def: EquipmentDefinition | undefined,
): boolean {
  return def?.slot === GearSlotKind.Weapon && canCharacterUseArmoryGear(character, def);
}

/** 判定角色的性別與一、二轉職業血統是否符合購買條件。 */
function canCharacterUseArmoryGear(character: Pick<Character, 'job' | 'promotion' | 'look'>, def: EquipmentDefinition): boolean {
  const requiredGender = (def as { readonly gender?: 'm' | 'f' }).gender;
  if (requiredGender && requiredGender !== character.look.gender) return false;
  if (!def.jobs || def.jobs.length === 0) return true;
  const lineage = new Set<string>(getJobLineage(character.job));
  if (character.promotion) {
    for (const jobId of getJobLineage(character.promotion)) lineage.add(jobId);
  }
  return def.jobs.some((jobId) => lineage.has(jobId));
}

/** 建立普通品質的可交易收藏裝備，以現有插槽規則決定卡槽數。 */
function collectionGear(id: number): Pick<GearInstance, 'itemId' | 'quality' | 'tier' | 'affixes' | 'isNew' | 'affixPoolRules' | 'cards'> {
  return {
    itemId: id, quality: 0, tier: 1, affixes: [], isNew: true, affixPoolRules: 2,
    cards: Array.from({ length: getCardSlotCount(id, 0) }, () => null),
  };
}

/** 列出具完整定義且可購買的收藏裝備及卡片。價格依回收價格計算。 */
export function listCollectionOffers(
  character: Pick<Character, 'job' | 'promotion' | 'look'>, kind: CollectionOffer['kind'],
): readonly CollectionOffer[] {
  if (kind === 'card') {
    return collectionCards.filter((id) => Boolean(getCardById(id)))
      .map((id) => ({ kind, id, price: Math.max(60, 2 * shopCardPrice(id)) }));
  }
  return COLLECTION_EQUIPMENT_IDS.flatMap((id) => {
    const def = getEquipmentById(id);
    return !def || def.starter || !canCharacterUseArmoryGear(character, def)
      ? [] : [{ kind, id, price: Math.max(60, 5 * computeItemSellPrice(collectionGear(id))) }];
  });
}

/** 重新核對可購買的品項與點數，以單份倉庫更新交付收藏商品。 */
export function buyCollectionOffer(
  stash: AccountStash, character: Pick<Character, 'job' | 'promotion' | 'look'>, offer: CollectionOffer,
): AccountStash | null {
  const current = listCollectionOffers(character, offer.kind).find(({ id }) => id === offer.id);
  if (!current || current.price !== offer.price || stash.kafra < current.price) return null;
  const kafra = stash.kafra - current.price;
  if (offer.kind === 'card') {
    const count = (stash.cards[offer.id] ?? 0) + 1;
    return Number.isSafeInteger(count) ? { ...stash, kafra, cards: { ...stash.cards, [offer.id]: count } } : null;
  }
  const uid = makeStarterWeaponUid();
  if (stash.inventory.some((item) => item.uid === uid)) return null;
  return { ...stash, kafra, inventory: [...stash.inventory, { ...collectionGear(offer.id), uid }] };
}

/** 列出目前角色可在武器商補購的新手武器清單（維持原作 `k_` 順序）。 */
export function listArmoryWeaponsForCharacter(
  character: Pick<Character, 'job' | 'promotion' | 'look'>,
): readonly EquipmentDefinition[] {
  const result: EquipmentDefinition[] = [];
  for (const itemId of ARMORY_STARTER_WEAPON_IDS) {
    const def = getEquipmentById(itemId);
    if (def && canCharacterEquipStarterWeapon(character, def)) {
      result.push(def);
    }
  }
  return result;
}

/** 計算指定角色在倉庫中已擁有的該把新手武器數量（對應 `y.itemId === m && y.owner === a`）。 */
export function countOwnedStarterWeapon(
  stash: Pick<AccountStash, 'inventory'>,
  characterId: string,
  itemId: number,
): number {
  let count = 0;
  for (const gear of stash.inventory) {
    if (gear.itemId === itemId && gear.owner === characterId) count += 1;
  }
  return count;
}

/**
 * 補購指定新手武器（對應原作 `VU(a)` 單機分支）：
 * 扣除 `ARMORY_WEAPON_PRICE` 卡普拉點數，並新增 `{ uid, itemId, cards, owner, isNew: true }` 至倉庫。
 */
export function buyArmoryStarterWeapon(
  stash: AccountStash,
  character: Pick<Character, 'id' | 'job' | 'promotion' | 'look'>,
  itemId: number,
  uid?: string,
): ArmoryPurchaseResult {
  if (!STARTER_WEAPON_ID_SET.has(itemId)) {
    return { ok: false, reason: 'invalid_item' };
  }
  const def = getEquipmentById(itemId);
  if (!def) {
    return { ok: false, reason: 'invalid_item' };
  }
  if (!canCharacterEquipStarterWeapon(character, def)) {
    return { ok: false, reason: 'cannot_equip' };
  }
  if (stash.kafra < ARMORY_WEAPON_PRICE) {
    return { ok: false, reason: 'insufficient_kafra' };
  }
  const item: GearInstance = {
    uid: uid ?? makeStarterWeaponUid(),
    itemId,
    cards: Array.from({ length: def.cardSlots }, () => null),
    owner: character.id,
    affixPoolRules: 2,
    isNew: true,
  };
  return {
    ok: true,
    item,
    stash: {
      ...stash,
      kafra: stash.kafra - ARMORY_WEAPON_PRICE,
      inventory: [...stash.inventory, item],
    },
  };
}
