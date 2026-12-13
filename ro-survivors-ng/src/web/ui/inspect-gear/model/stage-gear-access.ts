import type { AccountStash } from '@game/inventory';
import {
  CHARACTER_STORAGE_KEY, isCharacterRosterV1, normalizeCharacter, type Character, type CharacterV1,
} from '@game/characters';
import { EQUIPMENT_SLOTS } from '@game/items';
import { hasEquippedForgeChoice } from '@game/equipment';
import { evaluateStageUnlock, listStages } from '@game/stages';
import type { StoragePort } from '@web/adapters/storage';
import { computeGearInstanceScore } from './gear-tooltip';

/** 累計穿戴欄的正式 GS。舊分數只供既有入場資格遷移。 */
export function computeCharacterGearScore(character: Character, stash: AccountStash, legacy = false): number {
  let total = 0;
  for (const slot of EQUIPMENT_SLOTS) {
    const uid = character.equipped[slot.id];
    if (!uid) continue;
    const gear = stash.inventory.find((item) => item.uid === uid);
    if (gear) total += computeGearInstanceScore(gear, character.job, legacy);
  }
  return total;
}

/** 擷取舊 GS 可進的關卡。劇情入口與普通入口共用關卡的 GS 資格。 */
function previousStageAccess(record: CharacterV1, stash: AccountStash): readonly string[] {
  const character = normalizeCharacter(record);
  const progress = { ...character, gearScore: computeCharacterGearScore(character, stash, true) };
  const stages = new Set<string>();
  for (const expanded of [false, true]) {
    const catalog = listStages(expanded);
    for (const [index, stage] of catalog.entries()) {
      if (stage.gsMin <= 0) continue;
      const unlock = evaluateStageUnlock(progress, index, expanded, true);
      if (unlock?.unlocked && !unlock.closed && (unlock.storyOk || stage.story)) stages.add(stage.id);
    }
  }
  return [...stages];
}

/** 首次讀取既有名單時保存入場資格。儲存失敗時供本次讀取使用並於下次重試。 */
export function preserveStageGearAccess(
  storage: StoragePort, roster: readonly CharacterV1[], stash: AccountStash,
): readonly CharacterV1[] {
  const captured = new Map<string, readonly string[]>();
  const updated = roster.map((record) => {
    if (record.legacyStageGearAccess !== undefined || hasEquippedForgeChoice(stash.inventory, record.equipped ?? {})) return record;
    const access = previousStageAccess(record, stash);
    captured.set(record.id, access);
    return { ...record, legacyStageGearAccess: access };
  });
  if (!captured.size) return roster;
  try {
    const raw = storage.read(CHARACTER_STORAGE_KEY);
    const stored: unknown = raw === null ? undefined : JSON.parse(raw);
    if (isCharacterRosterV1(stored)) {
      const next = stored.map((record) => record.legacyStageGearAccess === undefined && captured.has(record.id)
        ? { ...record, legacyStageGearAccess: captured.get(record.id) }
        : record);
      if (next.some((record, index) => record !== stored[index])) {
        storage.write(CHARACTER_STORAGE_KEY, JSON.stringify(next));
      }
    }
  } catch {
    // 已算出的資格可供這次入場使用。持久化失敗留待下次讀取重試。
  }
  return updated;
}
