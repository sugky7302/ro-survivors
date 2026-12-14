import { refreshRuneTalents } from '@game/skills';
import {
  ACHIEVEMENT_STORAGE_KEY, normalizeAchievements, type AchievementProgress, COSMETICS_STORAGE_KEY,
  parseCosmeticCollection, wornCosmetics, PET_STORAGE_KEY, parsePetCollection,
} from '@game/inventory';
import { readAccountStash } from '@web/adapters/account-stash';
import { normalizeCharacter, type CharacterV1 } from '@game/characters';
import type { DifficultyConfig } from '@game/stages';
import { readProgressValue } from '@web/adapters/save-game';
import { readExpandedContentSetting } from '@web/adapters/settings';
import { computeCharacterGearScore, preserveStageGearAccess } from '@web/ui/inspect-gear';
import type { StoragePort } from '@web/adapters/storage';
import { type BattleInitConfig, prepareExpedition, RunMode } from '@game/stages';
export { battleRewards } from '@game/stages';

/** 取得戰鬥設定。穿戴的裝備等待升階選詞時拒絕入場。 */
export function battleConfig(
  storage: StoragePort, roster: readonly CharacterV1[], saved: CharacterV1,
  stageId: string, difficulty: DifficultyConfig, useIncense: boolean, resuming: boolean,
  towerStartFloor?: number, mode: RunMode = RunMode.Expedition,
): BattleInitConfig | null {
  // 重播可讀取舊倉庫和資格。遷移資料只留在這次入場，不寫回帳號。
  const source: StoragePort = mode !== RunMode.Expedition ? {
    keys: () => storage.keys(), read: key => storage.read(key),
    write: () => undefined, remove: () => undefined,
  } : storage;
  const stash = readAccountStash(source, roster);
  const protectedRoster = preserveStageGearAccess(source, roster, stash);
  const character = refreshRuneTalents(normalizeCharacter(protectedRoster.find(({ id }) => id === saved.id) ?? saved), stash.inventory);
  return prepareExpedition({
    character, stash, stageId, difficulty, useIncense, resuming, towerStartFloor,
    gearScore: computeCharacterGearScore(character, stash),
    expandedContent: readExpandedContentSetting(source),
    achievements: normalizeAchievements(
      readProgressValue(source, ACHIEVEMENT_STORAGE_KEY) as Partial<AchievementProgress> | undefined,
      roster.map(normalizeCharacter),
    ),
    pets: parsePetCollection(readProgressValue(source, PET_STORAGE_KEY)),
    wornCosmetics: wornCosmetics(parseCosmeticCollection(readProgressValue(source, COSMETICS_STORAGE_KEY)), saved.id),
  });
}
