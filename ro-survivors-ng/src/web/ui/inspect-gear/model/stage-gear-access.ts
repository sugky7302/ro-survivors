import type { AccountStash } from '@game/inventory';
import { CHARACTER_STORAGE_KEY, isCharacterRosterV1, type CharacterV1 } from '@game/characters';
import { captureStageGearAccess, mergeStageGearAccess } from '@game/stages';
import type { StoragePort } from '@web/adapters/storage';
export { computeCharacterGearScore } from '@game/equipment';

/** 首次讀取既有名單時保存入場資格。儲存失敗時供本次讀取使用並於下次重試。 */
export function preserveStageGearAccess(
  storage: StoragePort, roster: readonly CharacterV1[], stash: AccountStash,
): readonly CharacterV1[] {
  const { captured, updated } = captureStageGearAccess(roster, stash);
  if (!captured.size) return roster;
  try {
    const raw = storage.read(CHARACTER_STORAGE_KEY);
    const stored: unknown = raw === null ? undefined : JSON.parse(raw);
    if (isCharacterRosterV1(stored)) {
      const next = mergeStageGearAccess(stored, captured);
      if (next !== stored) {
        storage.write(CHARACTER_STORAGE_KEY, JSON.stringify(next));
      }
    }
  } catch {
    // 已算出的資格可供這次入場使用。持久化失敗留待下次讀取重試。
  }
  return updated;
}
