import { COSMETIC_DEFINITIONS } from './cosmetics.catalog';
import { COSMETIC_HIDE, COSMETIC_KILL_GOAL, COSMETIC_SLOTS, HEAD_SLOTS } from './cosmetics.constants';
import type { CosmeticDefinition } from './cosmetic-catalog.schema';
import type { CosmeticAppearance, CosmeticCollection, CosmeticSlot, WornCosmetics } from './cosmetics.types';
import { TOWER_DYE_REWARDS, type TowerDyeReward } from './tower-dyes.catalog';

/** 允許隱藏原裝備並處理多部位遮蓋的頭飾欄位。 */
type HeadSlot = (typeof HEAD_SLOTS)[number];

export const COSMETIC_CATALOG: readonly CosmeticDefinition[] = COSMETIC_DEFINITIONS;
const lookup = new Map(COSMETIC_CATALOG.map((definition) => [definition.id, definition]));
const hideableSlots: ReadonlySet<CosmeticSlot> = new Set(HEAD_SLOTS);

/** 依識別碼取得外觀定義。未知外觀回傳 undefined。 */
export function cosmeticDefinition(id: number): CosmeticDefinition | undefined {
  return lookup.get(id);
}

/** 合併已登記的外觀。重複取得同一外觀不會增加收藏數。 */
export function grantCosmetics(collection: CosmeticCollection, ids: readonly number[]): CosmeticCollection {
  const owned = new Set(collection.owned);
  for (const id of ids) if (lookup.has(id)) owned.add(id);
  return owned.size === collection.owned.length ? collection : { ...collection, owned: [...owned] };
}

/** 加總每項外觀指定的怪物擊殺數，授予達到門檻的外觀。 */
export function unlockKillCosmetics(collection: CosmeticCollection, kills: Readonly<Record<string, number>>): CosmeticCollection {
  const unlocked = COSMETIC_CATALOG.filter((definition) => definition.kills &&
    definition.kills.reduce((sum, id) => sum + (kills[id] ?? 0), 0) >= COSMETIC_KILL_GOAL);
  return grantCosmetics(collection, unlocked.map(({ id }) => id));
}

/** 只授予目錄中有掉落來源且本局取得的外觀。 */
export function unlockLootCosmetics(collection: CosmeticCollection, itemIds: readonly number[]): CosmeticCollection {
  return grantCosmetics(collection, itemIds.filter((id) => cosmeticDefinition(id)?.drop));
}

// 來源：build/main-B5fPZH1M.js 的 dx()。
/** 依碎片色號讀取舊目錄的造型群組。兌換前須排除成就限定款。 */
export function festivalCosmeticIds(ball: number): readonly number[] {
  return COSMETIC_CATALOG.filter((definition) => definition.ball === ball).map(({ id }) => id);
}

/** 依最佳樓層回傳尚未解鎖的下一個塔染料（來源：main-B5fPZH1M.js 的 `e3()`）。 */
export function nextTowerDyeReward(bestFloor: number, unlockedDyes: readonly (number | string)[] = []): TowerDyeReward | undefined {
  const owned = new Set(unlockedDyes);
  let next: TowerDyeReward | undefined;
  for (const reward of TOWER_DYE_REWARDS) {
    if (bestFloor >= reward.floor && !owned.has(reward.name) && !owned.has(reward.dyeId) && (!next || reward.floor < next.floor)) {
      next = reward;
    }
  }
  return next;
}

// 來源：build/soul_linker-JI7_ZzFw.js 的 BX()。
/** 依通關樓層選出尚未取得且需求樓層最低的外觀。 */
export function nextTowerCosmetic(
  collection: CosmeticCollection, floor: number, catalog: readonly CosmeticDefinition[] = COSMETIC_CATALOG,
): number | undefined {
  const owned = new Set(collection.owned);
  let reward: { readonly id: number; readonly floor: number } | undefined;
  for (const { id, tower } of catalog) {
    if (tower && floor >= tower && !owned.has(id) && (!reward || tower < reward.floor)) reward = { id, floor: tower };
  }
  return reward?.id;
}

/** 確認外觀已解鎖並符合欄位。隱藏值僅適用於頭飾。 */
function isValidSlotValue(owned: ReadonlySet<number>, slot: CosmeticSlot, value: number): boolean {
  if (value === COSMETIC_HIDE) return hideableSlots.has(slot);
  return owned.has(value) && cosmeticDefinition(value)?.slot === slot;
}

/** 讀取角色的穿戴選擇，排除未持有或部位不符的紀錄。 */
export function wornCosmetics(collection: CosmeticCollection, characterId: string): WornCosmetics {
  if (!Object.hasOwn(collection.worn, characterId)) return {};
  const saved = collection.worn[characterId];
  const owned = new Set(collection.owned);
  const worn: Partial<Record<CosmeticSlot, number>> = {};
  for (const slot of COSMETIC_SLOTS) {
    const id = saved[slot];
    if (id !== undefined && isValidSlotValue(owned, slot, id)) worn[slot] = id;
  }
  return worn;
}

/** 更新單一角色的穿戴選擇並解除互相遮蓋的部位。傳入 null 可卸下外觀。 */
export function wearCosmetic(
  collection: CosmeticCollection, characterId: string, slot: CosmeticSlot, id: number | null,
): CosmeticCollection {
  if (id !== null && !isValidSlotValue(new Set(collection.owned), slot, id)) return collection;
  const worn = { ...wornCosmetics(collection, characterId) };
  if (id === null) delete worn[slot];
  else {
    worn[slot] = id;
    for (const other of COSMETIC_SLOTS) {
      const existing = worn[other];
      if (other !== slot && existing && (
        cosmeticDefinition(id)?.covers?.includes(other) || cosmeticDefinition(existing)?.covers?.includes(slot)
      )) delete worn[other];
    }
  }
  const updated = { ...collection.worn };
  if (Object.keys(worn).length) return { ...collection, worn: { ...updated, [characterId]: worn } };
  delete updated[characterId];
  return { ...collection, worn: updated };
}

/** 依素材可用性與部位相容性套用外觀，保留原始裝備資料。 */
export function applyCosmeticAppearance(
  equipment: CosmeticAppearance, worn: WornCosmetics,
  spriteExists: (slot: CosmeticSlot, id: number) => boolean,
): CosmeticAppearance {
  const appearance = { ...equipment };
  const headFields = { head_top: 'headTop', head_mid: 'headMid', head_low: 'headLow' } as const;
  const covered = new Set<HeadSlot>();
  for (const slot of HEAD_SLOTS) {
    const id = worn[slot];
    if (id === COSMETIC_HIDE) delete appearance[headFields[slot]];
    else if (id && spriteExists(slot, id)) {
      appearance[headFields[slot]] = id;
      for (const other of HEAD_SLOTS) if (cosmeticDefinition(id)?.covers?.includes(other)) covered.add(other);
    }
  }
  for (const slot of covered) delete appearance[headFields[slot]];

  if (worn.weapon && equipment.weapon && !equipment.offhand &&
    equipment.weaponType === cosmeticDefinition(worn.weapon)?.wtype && spriteExists('weapon', worn.weapon)) {
    appearance.weapon = worn.weapon;
  }
  if (worn.shield && equipment.shield && spriteExists('shield', worn.shield)) appearance.shield = worn.shield;
  return appearance;
}
