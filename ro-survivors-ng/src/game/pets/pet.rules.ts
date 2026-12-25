import { PET_DEFINITIONS } from './pets.catalog';
import type { PetBonus, PetDefinition } from './pet-catalog.schema';
import {
  FESTIVAL_SNAKE_PET_ID, PET_ACCESSORY_MULTIPLIER, PET_ACCESSORY_PRICE, PET_EVOLUTION_KILLS, PET_EVOLUTION_KILL_EXEMPT_ID,
  PET_INITIAL_INTIMACY, PET_INTIMACY_SECONDS, PET_INTIMACY_TIERS, PET_MAX_INTIMACY,
} from './pet.constants';
import type { PetCollection, PetEvolutionResult, PetPurchaseResult, PetRunResult } from './pet.types';

/** 親密度加成的屬性鍵。只有六大素質需要四捨五入。 */
type PetStat = PetBonus['stat'];

export const PET_CATALOG: readonly PetDefinition[] = PET_DEFINITIONS;
const pets = new Map<string, PetDefinition>(PET_CATALOG.map((definition) => [definition.id, definition]));
const hatchableEggs = new Map(PET_CATALOG.filter(({ id, from, secret }) =>
  !from && (!secret || id === FESTIVAL_SNAKE_PET_ID || id === 'garm'))
  .map(({ egg, id }) => [egg, id]));
const roundedStats: ReadonlySet<PetStat> = new Set(['str', 'agi', 'vit', 'int', 'dex', 'luk']);

/** 依收藏識別碼查詢寵物。未知識別碼回傳 undefined。 */
export function petDefinition(id: string): PetDefinition | undefined {
  return pets.get(id);
}

/** 按目錄順序列出可見寵物。隱藏寵物須先取得才能顯示。 */
export function visiblePetDefinitions(collection: PetCollection): readonly PetDefinition[] {
  return PET_CATALOG.filter(({ id, secret }) => !secret || Object.hasOwn(collection.pets, id));
}

/** 確認寵物仍在目錄內且帳號已持有。 */
export function canEquipPet(collection: PetCollection, id: string): boolean {
  return pets.has(id) && Object.hasOwn(collection.pets, id);
}

/** 依親密度門檻選取可用的最高加成階級。 */
export function petIntimacyTier(intimacy: number): (typeof PET_INTIMACY_TIERS)[number] {
  if (intimacy >= PET_INTIMACY_TIERS[2].min) return PET_INTIMACY_TIERS[2];
  return intimacy >= PET_INTIMACY_TIERS[1].min ? PET_INTIMACY_TIERS[1] : PET_INTIMACY_TIERS[0];
}

/** 依親密度與配件換算已持有寵物的能力加成。未持有時回傳空清單。 */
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

/** 依已購買的配件選擇寵物圖示識別碼。缺少配件圖時沿用基本圖。 */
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

/** 來源寵物須忠誠，愛麗莎免擊殺門檻。成功時保留原寵物並新增進化後的寵物。 */
export function evolvePet(
  collection: PetCollection, id: string, kills: Readonly<Record<string, number>>, now: number,
): PetEvolutionResult {
  const base = petDefinition(id)?.from;
  if (!base) return { ok: false, reason: 'not-evolution' };
  if (Object.hasOwn(collection.pets, id)) return { ok: false, reason: 'already-owned' };
  if (!Object.hasOwn(collection.pets, base)) return { ok: false, reason: 'missing-parent' };
  if (collection.pets[base].intimacy < PET_INTIMACY_TIERS[2].min) return { ok: false, reason: 'not-loyal' };
  if (id !== PET_EVOLUTION_KILL_EXEMPT_ID && (kills[id] ?? 0) < PET_EVOLUTION_KILLS) return { ok: false, reason: 'not-enough-kills' };
  return { ok: true, collection: grantPet(collection, id, now) };
}
