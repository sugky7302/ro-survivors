import type { PetTraining } from './pet-training-config';
import { PET_DEFINITIONS, type PetId } from './data/pet-catalog.data';

export const PET_STORAGE_KEY = 'ro-survivors.pets.v1';
// 來源：build/main-B5fPZH1M.js 的 fb、D5、O_、tl、gn、Wn 與 Si。
export const PET_INITIAL_INTIMACY = 250;
export const PET_MAX_INTIMACY = 1000;
export const PET_INTIMACY_SECONDS = 5;
export const PET_ACCESSORY_PRICE = 200;
export const PET_ACCESSORY_MULTIPLIER = 1.5;
export const PET_EVOLUTION_KILLS = 5;
/** 原作 main un(boss)：一般怪物 0.001、頭目與小頭目 0.01；實際機率再乘上掉落倍率。 */
export const PET_EGG_DROP_CHANCE = { mob: 0.001, boss: 0.01 } as const;
export const PET_INTIMACY_TIERS = [
  { name: 'Neutral', quality: 0, min: 0, multiplier: 0.5 },
  { name: 'Cordial', quality: 1, min: 750, multiplier: 0.75 },
  { name: 'Leal', quality: 2, min: 910, multiplier: 1 },
] as const;

export type { PetId } from './data/pet-catalog.data';
type PetStat = (typeof PET_DEFINITIONS)[number]['bonuses'][number]['stat'];

export interface PetBonus { readonly stat: PetStat; readonly value: number }

export interface PetDefinition {
  readonly id: PetId;
  readonly egg: number;
  readonly acc?: number;
  readonly from?: PetId;
  readonly bonuses: readonly PetBonus[];
  readonly secret?: boolean;
  readonly scale?: number;
  readonly accessorySprite?: boolean;
}

export interface PetEntry { readonly intimacy: number; readonly at?: number; readonly acc?: boolean }
/** 帳號共用的寵物收藏與訓練紀錄。 */
export interface PetCollection {
  readonly pets: Readonly<Record<string, PetEntry>>;
  readonly training?: PetTraining;
}

export const PET_CATALOG: readonly PetDefinition[] = PET_DEFINITIONS;
export const FESTIVAL_SNAKE_PET_ID = 'dark_snake_lord';
const pets = new Map<string, PetDefinition>(PET_CATALOG.map((definition) => [definition.id, definition]));
const hatchableEggs = new Map(PET_CATALOG.filter(({ id, from, secret }) =>
  !from && (!secret || id === FESTIVAL_SNAKE_PET_ID))
  .map(({ egg, id }) => [egg, id]));
const roundedStats: ReadonlySet<PetStat> = new Set(['str', 'agi', 'vit', 'int', 'dex', 'luk']);

export function petDefinition(id: string): PetDefinition | undefined {
  return pets.get(id);
}

export function visiblePetDefinitions(collection: PetCollection): readonly PetDefinition[] {
  return PET_CATALOG.filter(({ id, secret }) => !secret || Object.hasOwn(collection.pets, id));
}

export function canEquipPet(collection: PetCollection, id: string): boolean {
  return pets.has(id) && Object.hasOwn(collection.pets, id);
}

export function petIntimacyTier(intimacy: number): (typeof PET_INTIMACY_TIERS)[number] {
  if (intimacy >= PET_INTIMACY_TIERS[2].min) return PET_INTIMACY_TIERS[2];
  return intimacy >= PET_INTIMACY_TIERS[1].min ? PET_INTIMACY_TIERS[1] : PET_INTIMACY_TIERS[0];
}

export function petBonuses(collection: PetCollection, id: string): readonly PetBonus[] {
  const definition = petDefinition(id);
  if (!definition || !Object.hasOwn(collection.pets, id)) return [];
  const state = collection.pets[id];
  const multiplier = petIntimacyTier(state.intimacy).multiplier * (state.acc ? PET_ACCESSORY_MULTIPLIER : 1);
  return definition.bonuses.map(({ stat, value }) => ({
    stat,
    value: roundedStats.has(stat) ? Math.round(value * multiplier) : value * multiplier,
  }));
}

export function petSpriteId(collection: PetCollection, id: string): string | undefined {
  const definition = petDefinition(id);
  if (!definition || !Object.hasOwn(collection.pets, id)) return undefined;
  return collection.pets[id].acc && definition.accessorySprite ? `${id}_acc` : `${id}_pet`;
}

/** 只新增尚未持有的寵物，並保留帳號訓練。 */
export function grantPet(collection: PetCollection, id: string, now: number): PetCollection {
  if (!pets.has(id) || Object.hasOwn(collection.pets, id)) return collection;
  return { ...collection, pets: { ...collection.pets, [id]: { intimacy: PET_INITIAL_INTIMACY, at: now } } };
}

export interface PetRunResult {
  readonly carried?: string;
  readonly seconds: number;
  readonly eggs: readonly number[];
  readonly now: number;
  readonly skipped?: boolean;
}

/** 依場次結果更新親密度與收藏。 */
export function settlePetRun(collection: PetCollection, result: PetRunResult): PetCollection {
  if (result.skipped) return collection;
  const updated = { ...collection.pets };
  for (const egg of result.eggs) {
    const id = hatchableEggs.get(egg);
    if (id && !Object.hasOwn(updated, id)) updated[id] = { intimacy: PET_INITIAL_INTIMACY, at: result.now };
  }
  if (result.carried && Object.hasOwn(updated, result.carried)) {
    const state = updated[result.carried];
    const gain = Number.isFinite(result.seconds) ? Math.max(0, Math.floor(result.seconds / PET_INTIMACY_SECONDS)) : 0;
    updated[result.carried] = { ...state, intimacy: Math.min(PET_MAX_INTIMACY, state.intimacy + gain) };
  }
  return { ...collection, pets: updated };
}

export type PetPurchaseResult =
  | { readonly ok: true; readonly collection: PetCollection; readonly kafra: number }
  | { readonly ok: false; readonly reason: 'no-accessory' | 'not-owned' | 'already-purchased' | 'not-cordial' | 'insufficient-kafra' };

/** 驗證親密度及錢包後購買配件。 */
export function buyPetAccessory(collection: PetCollection, id: string, kafra: number): PetPurchaseResult {
  if (!petDefinition(id)?.acc) return { ok: false, reason: 'no-accessory' };
  if (!Object.hasOwn(collection.pets, id)) return { ok: false, reason: 'not-owned' };
  const current = collection.pets[id];
  if (current.acc) return { ok: false, reason: 'already-purchased' };
  if (current.intimacy < PET_INTIMACY_TIERS[1].min) return { ok: false, reason: 'not-cordial' };
  if (!Number.isSafeInteger(kafra) || kafra < PET_ACCESSORY_PRICE) return { ok: false, reason: 'insufficient-kafra' };
  return {
    ok: true, kafra: kafra - PET_ACCESSORY_PRICE,
    collection: { ...collection, pets: { ...collection.pets, [id]: { ...current, acc: true } } },
  };
}

export type PetEvolutionResult =
  | { readonly ok: true; readonly collection: PetCollection }
  | { readonly ok: false; readonly reason: 'not-evolution' | 'already-owned' | 'missing-parent' | 'not-loyal' | 'not-enough-kills' };

export function evolvePet(
  collection: PetCollection, id: string, kills: Readonly<Record<string, number>>, now: number,
): PetEvolutionResult {
  const base = petDefinition(id)?.from;
  if (!base) return { ok: false, reason: 'not-evolution' };
  if (Object.hasOwn(collection.pets, id)) return { ok: false, reason: 'already-owned' };
  if (!Object.hasOwn(collection.pets, base)) return { ok: false, reason: 'missing-parent' };
  if (collection.pets[base].intimacy < PET_INTIMACY_TIERS[2].min) return { ok: false, reason: 'not-loyal' };
  if (!((kills[id] ?? 0) >= PET_EVOLUTION_KILLS)) return { ok: false, reason: 'not-enough-kills' };
  return { ok: true, collection: grantPet(collection, id, now) };
}
