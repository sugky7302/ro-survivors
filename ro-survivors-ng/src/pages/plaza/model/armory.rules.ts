/**
 * 廣場武器商（Armero）純規則：依原作 main-B5fPZH1M.js 的 `VU(a)`（@923417）、`k_` 與 `Ml = 60`（@56559）。
 * 僅允許目前角色補購自身職業（含一轉血統）與性別可裝備的新手武器，每把 60 卡普拉點數，
 * 購入後標記 owner 與 isNew 放入帳號倉庫。
 */

import type { AccountStash, GearInstance } from '@entities/account-stash';
import type { Character } from '@entities/character';
import { getEquipmentById, GearSlotKind, type EquipmentDefinition } from '@entities/item';
import { getJobLineage } from '@entities/talent';

/** 原作 `k_`（@56559）：武器商販售的 7 把新手武器 ID 清單。 */
export const ARMORY_STARTER_WEAPON_IDS = [1101, 1601, 1701, 1501, 1201, 1301, 13101] as const;

/** 原作 `Ml = 60`（@56559）：每把新手武器的補購價格（卡普拉點數）。 */
export const ARMORY_WEAPON_PRICE = 60;

const STARTER_WEAPON_ID_SET: ReadonlySet<number> = new Set(ARMORY_STARTER_WEAPON_IDS);

export type ArmoryPurchaseError = 'invalid_item' | 'cannot_equip' | 'insufficient_kafra';

export type ArmoryPurchaseResult =
  | { readonly ok: true; readonly stash: AccountStash; readonly item: GearInstance }
  | { readonly ok: false; readonly reason: ArmoryPurchaseError };

function makeStarterWeaponUid(): string {
  return `arm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** 檢查角色是否可裝備指定新手武器（對應原作 `Ao(e, Ae[l])`：職業血統與性別檢查）。 */
export function canCharacterEquipStarterWeapon(
  character: Pick<Character, 'job' | 'promotion' | 'look'>,
  def: EquipmentDefinition | undefined,
): boolean {
  if (!def || def.slot !== GearSlotKind.Weapon) return false;
  const requiredGender = (def as { readonly gender?: 'm' | 'f' }).gender;
  if (requiredGender && requiredGender !== character.look.gender) return false;
  if (!def.jobs || def.jobs.length === 0) return true;
  const lineage = new Set<string>(getJobLineage(character.job));
  if (character.promotion) {
    for (const jobId of getJobLineage(character.promotion)) lineage.add(jobId);
  }
  return def.jobs.some((jobId) => lineage.has(jobId));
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
