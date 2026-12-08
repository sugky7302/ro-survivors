import { COSMETIC_DEFINITIONS } from './data/cosmetic-catalog.data';

export const COSMETICS_STORAGE_KEY = 'ro-survivors.cosmetics.v1';
// 來源：build/soul_linker-JI7_ZzFw.js 的 zf、_P、DX 與 ef。
export const COSMETIC_SLOTS = ['head_top', 'head_mid', 'head_low', 'weapon', 'shield'] as const;
const headSlots = ['head_top', 'head_mid', 'head_low'] as const;
export const COSMETIC_HIDE = 0;
export const COSMETIC_KILL_GOAL = 200;

export type CosmeticSlot = (typeof COSMETIC_SLOTS)[number];
type HeadSlot = (typeof headSlots)[number];
export type WornCosmetics = Readonly<Partial<Record<CosmeticSlot, number>>>;
export interface CosmeticCollection {
  readonly owned: readonly number[];
  readonly worn: Readonly<Record<string, WornCosmetics>>;
}
export interface CosmeticDefinition {
  readonly id: number;
  readonly slot: CosmeticSlot;
  readonly covers?: readonly CosmeticSlot[];
  readonly kills?: readonly string[];
  readonly drop?: readonly string[];
  readonly ball?: number;
  readonly tower?: number;
  readonly wtype?: string;
}

export const COSMETIC_CATALOG: readonly CosmeticDefinition[] = COSMETIC_DEFINITIONS;
const lookup = new Map(COSMETIC_CATALOG.map((definition) => [definition.id, definition]));
const hideableSlots: ReadonlySet<CosmeticSlot> = new Set(headSlots);

export function cosmeticDefinition(id: number): CosmeticDefinition | undefined {
  return lookup.get(id);
}

export function grantCosmetics(collection: CosmeticCollection, ids: readonly number[]): CosmeticCollection {
  const owned = new Set(collection.owned);
  for (const id of ids) if (lookup.has(id)) owned.add(id);
  return owned.size === collection.owned.length ? collection : { ...collection, owned: [...owned] };
}

export function unlockKillCosmetics(collection: CosmeticCollection, kills: Readonly<Record<string, number>>): CosmeticCollection {
  const unlocked = COSMETIC_CATALOG.filter((definition) => definition.kills &&
    definition.kills.reduce((sum, id) => sum + (kills[id] ?? 0), 0) >= COSMETIC_KILL_GOAL);
  return grantCosmetics(collection, unlocked.map(({ id }) => id));
}

export function unlockLootCosmetics(collection: CosmeticCollection, itemIds: readonly number[]): CosmeticCollection {
  return grantCosmetics(collection, itemIds.filter((id) => cosmeticDefinition(id)?.drop));
}

// 來源：build/main-B5fPZH1M.js 的 dx()。
export function festivalCosmeticIds(ball: number): readonly number[] {
  return COSMETIC_CATALOG.filter((definition) => definition.ball === ball).map(({ id }) => id);
}

/** 單機塔的染色獎勵，以實際通過的樓層決定。 */
export interface TowerDyeReward {
  readonly dyeId: number;
  readonly name: string;
  readonly floor: number;
}

export const TOWER_DYE_REWARDS: readonly TowerDyeReward[] = [
  { dyeId: 33, name: 'Bronze Sentry', floor: 30 },
  { dyeId: 32, name: 'Blood Savage', floor: 50 },
  { dyeId: 23, name: 'Black Guard', floor: 60 },
];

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

function isValidSlotValue(owned: ReadonlySet<number>, slot: CosmeticSlot, value: number): boolean {
  if (value === COSMETIC_HIDE) return hideableSlots.has(slot);
  return owned.has(value) && cosmeticDefinition(value)?.slot === slot;
}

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

export interface CosmeticAppearance {
  readonly headTop?: number;
  readonly headMid?: number;
  readonly headLow?: number;
  readonly weapon?: number;
  readonly weaponType?: string;
  readonly shield?: number;
  readonly offhand?: number;
}

export function applyCosmeticAppearance(
  equipment: CosmeticAppearance, worn: WornCosmetics,
  spriteExists: (slot: CosmeticSlot, id: number) => boolean,
): CosmeticAppearance {
  const appearance = { ...equipment };
  const headFields = { head_top: 'headTop', head_mid: 'headMid', head_low: 'headLow' } as const;
  const covered = new Set<HeadSlot>();
  for (const slot of headSlots) {
    const id = worn[slot];
    if (id === COSMETIC_HIDE) delete appearance[headFields[slot]];
    else if (id && spriteExists(slot, id)) {
      appearance[headFields[slot]] = id;
      for (const other of headSlots) if (cosmeticDefinition(id)?.covers?.includes(other)) covered.add(other);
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
