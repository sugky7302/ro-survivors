import {
  ACHIEVEMENT_STORAGE_KEY, normalizeAchievements, type AchievementProgress, COSMETICS_STORAGE_KEY,
  parseCosmeticCollection, wornCosmetics, PET_STORAGE_KEY, parsePetCollection,
} from '@game/inventory';
import { ROOM_TRIAL, canStartRoom } from '@web/shared/room-trial';
import { readAccountStash } from '@web/adapters/account-stash';
import { normalizeCharacter, type CharacterV1 } from '@game/characters';
import type { DifficultyConfig } from '@game/stages';
import { readProgressValue } from '@web/adapters/save-game';
import { readExpandedContentSetting } from '@web/adapters/settings';
import { computeCharacterGearScore, preserveStageGearAccess } from '@web/ui/inspect-gear';
import type { StoragePort } from '@web/adapters/storage';
import { type BattleInitConfig, prepareExpedition, RunMode } from '@game/stages';
export { battleRewards } from '@game/stages';

/** 取得戰鬥設定。僅限隔離的開發試玩路由可指定 talentTrial。待選升階詞時拒絕入場。 */
export function battleConfig(
  storage: StoragePort, roster: readonly CharacterV1[], saved: CharacterV1,
  stageId: string, difficulty: DifficultyConfig, useIncense: boolean, resuming: boolean,
  towerStartFloor?: number, mode: RunMode = RunMode.Expedition, options: { talentTrial?: boolean; roomFloor?: number } = {},
): BattleInitConfig | null {
  // 重播可讀取舊倉庫和資格。遷移資料只留在這次入場，不寫回帳號。
  const source: StoragePort = mode !== RunMode.Expedition ? {
    keys: () => storage.keys(), read: key => storage.read(key),
    write: () => undefined, remove: () => undefined,
  } : storage;
  const stash = readAccountStash(source, roster);
  const protectedRoster = preserveStageGearAccess(source, roster, stash);
  const character = normalizeCharacter(protectedRoster.find(({ id }) => id === saved.id) ?? saved);
  const roomFloor = options.roomFloor ?? 1;
  if (ROOM_TRIAL && !canStartRoom(stageId, roomFloor, character.stagesCleared)) return null;
  const config = prepareExpedition({
    character, stash, stageId, difficulty, useIncense, resuming, towerStartFloor, talentTrial: options.talentTrial,
    roomTrial: ROOM_TRIAL || undefined,
    gearScore: computeCharacterGearScore(character, stash),
    expandedContent: readExpandedContentSetting(source),
    achievements: normalizeAchievements(
      readProgressValue(source, ACHIEVEMENT_STORAGE_KEY) as Partial<AchievementProgress> | undefined,
      roster.map(normalizeCharacter),
    ),
    pets: parsePetCollection(readProgressValue(source, PET_STORAGE_KEY)),
    wornCosmetics: wornCosmetics(parseCosmeticCollection(readProgressValue(source, COSMETICS_STORAGE_KEY)), saved.id),
  });
  return config && ROOM_TRIAL ? { ...config, roomFloor } : config;
}
