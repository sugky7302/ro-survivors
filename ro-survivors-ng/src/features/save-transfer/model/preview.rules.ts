/**
 * 匯出前預覽的計算（原作 `save-transfer.js` 的 `preview(save, true)`，commit 3c883b1）。
 * 純函式，方便單元測試。
 */
import type { CharacterV1 } from '@entities/character';
import type { GameSave } from '@entities/save-game';
import { runSnapshotKey } from '@entities/run-session';

export interface SavePreviewCounts {
  readonly characters: number;
  readonly runs: number;
  readonly gear: number;
  readonly cards: number;
  readonly pets: number;
  readonly cosmetics: number;
}

interface InventoryItem {
  readonly uid: string;
  readonly itemId: number;
}

function asArray<T>(value: unknown): readonly T[] {
  return Array.isArray(value) ? (value as readonly T[]) : [];
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** 依 `slot` 排序的角色（原作 `[...characters].sort((l, r) => l.slot - r.slot)`）。 */
export function previewCharacters(save: GameSave | null): readonly CharacterV1[] {
  const characters = asArray<CharacterV1>(
    save?.data['ro-survivors.characters.v1'],
  );
  return [...characters].sort((left, right) => left.slot - right.slot);
}

/** 預覽用的裝備清單：優先帳號倉庫，否則各角色自己的物品欄（原作同一規則）。 */
export function previewGear(save: GameSave | null, characters: readonly CharacterV1[]): readonly InventoryItem[] {
  const account = asRecord(save?.data['ro-survivors.account.v1']);
  const accountInventory = asArray<InventoryItem>(account['inventory']);
  if (accountInventory.length) return accountInventory;
  return characters.flatMap((character) => asArray<InventoryItem>(character.inventory));
}

/** 原作概況列：角色、未完成關卡、裝備、卡片、寵物、外觀。 */
export function buildSavePreviewCounts(save: GameSave | null): SavePreviewCounts {
  const characters = previewCharacters(save);
  const data = save?.data ?? {};
  const account = asRecord(data['ro-survivors.account.v1']);
  const accountCards = account['cards'];
  const cardStores = accountCards
    ? [asRecord(accountCards)]
    : characters.map((character) => asRecord(character.cards));
  const cards = cardStores
    .flatMap((store) => Object.values(store))
    .reduce<number>((sum, count) => sum + (typeof count === 'number' ? count : 0), 0);
  return {
    characters: characters.length,
    runs: characters.filter((character) => Boolean(data[runSnapshotKey(character.id)])).length,
    gear: previewGear(save, characters).length,
    cards,
    pets: Object.keys(asRecord(asRecord(data['ro-survivors.pets.v1'])['pets'])).length,
    cosmetics: asArray(asRecord(data['ro-survivors.cosmetics.v1'])['owned']).length,
  };
}

/** 每個角色已穿戴的裝備 uid 清單（依 `equipped` 的插入順序）。 */
export function equippedUids(character: CharacterV1): readonly string[] {
  return Object.values(character.equipped ?? {}).filter(
    (uid): uid is string => typeof uid === 'string' && uid.length > 0,
  );
}
