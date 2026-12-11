import { ACCOUNT_STASH_STORAGE_KEY, isAccountStashV1 } from '@entities/account-stash';
import { ACHIEVEMENT_STORAGE_KEY, progressionDyes } from '@entities/achievement';
import { isCharacterRosterV1, migrateStandalonePromotion } from '@entities/character';
import { TOWER_DYE_REWARDS } from '@entities/cosmetics';
import { isRunStage, isRunSnapshotV1 } from '@entities/run-session';
import {
  createSaveV1,
  createStandaloneSave,
  parseStandaloneSave,
  isSaveRecord,
  parseSaveV1,
  readProgressEntries,
  saveV1Entries,
  replaceProgressEntries,
  SAVE_CHARACTERS_KEY,
} from '@entities/save-game';
import { bestClearedTowerFloor } from '@entities/tower';
import type { GameSave, SaveV1, SaveValidators, StandaloneSave } from '@entities/save-game';
import type { StoragePort } from '@shared/lib/storage';
import { projectForgeArchive, type ForgeV1Difference } from './forge-transfer';

export { PendingForgeExportError } from './forge-transfer';

export const gameSaveValidators: SaveValidators = {
  characters: isCharacterRosterV1,
  account: isAccountStashV1,
  run: isRunSnapshotV1,
};

/** 在相容 v1 封套內更新二轉角色與染色，並省略新版試煉標記。 */
function migrateTransferProgress(save: SaveV1): SaveV1 {
  const roster = save.data[SAVE_CHARACTERS_KEY];
  if (!isCharacterRosterV1(roster)) return save;
  const data = { ...save.data, [SAVE_CHARACTERS_KEY]: roster.map(
    ({ promotionTrialClaimed: _trial, ...character }) => migrateStandalonePromotion(character),
  ) };
  const stored = data[ACHIEVEMENT_STORAGE_KEY];
  const achievements = isSaveRecord(stored) ? stored : {};
  const best = bestClearedTowerFloor(roster);
  const towerDyes = TOWER_DYE_REWARDS.filter(({ floor }) => floor <= best).map(({ name }) => name);
  const dyes = [...new Set([...progressionDyes(achievements['dyes'], roster), ...towerDyes])];
  if (dyes.length || Array.isArray(achievements['dyes'])) data[ACHIEVEMENT_STORAGE_KEY] = { ...achievements, dyes };
  return { ...save, data };
}

/** 驗證相容 v1 或單機備份。舊版產生的 v1 新制欄位也依相容規則投影。 */
export function readTransferSave(raw: string): GameSave {
  const full = parseStandaloneSave(raw, {
    ...gameSaveValidators, run: (value) => isRunSnapshotV1(value, (id) => id === 'endless' || isRunStage(id)),
  });
  if (full) return full;
  return projectForgeArchive(migrateTransferProgress(parseSaveV1(raw, gameSaveValidators)), true).save;
}

/** 建立可供玩家確認的相容匯出與差異清單。 */
export function previewTransferSave(
  storage: StoragePort, now: Date,
): { readonly save: SaveV1; readonly differences: readonly ForgeV1Difference[] } {
  return projectForgeArchive(migrateTransferProgress(createSaveV1(readProgressEntries(storage), now)));
}

/** 以原作單機格式匯出。玩家必須先完成已支付的選詞。 */
export function createTransferSave(storage: StoragePort, now: Date): SaveV1 {
  return previewTransferSave(storage, now).save;
}

/** 匯出完整的新制裝備和待選候選。 */
export function createFullTransferSave(storage: StoragePort, now: Date): StandaloneSave {
  return createStandaloneSave(createSaveV1(readProgressEntries(storage), now));
}

/** 先下載可還原的備份再替換進度。舊帳號保留 v1 自動備份形狀。 */
export function transferBackup(
  storage: StoragePort,
  save: GameSave,
  now: Date,
  downloadBackup: (backup: GameSave) => void,
): void {
  const source = createSaveV1(readProgressEntries(storage), now);
  downloadBackup(needsStandaloneBackup(source) ? createStandaloneSave(source) : migrateTransferProgress(source));
  const data = retainPromotionTrialClaims(save.version === 2 ? save.data : migrateTransferProgress(save).data, source.data);
  replaceProgressEntries(saveV1Entries({ format: 'ro-survivors-save', version: 1, exportedAt: save.exportedAt, data }), storage);
}

/** 匯入同一角色的較舊存檔時保留本機已領取標記。角色 ID 用來區別不同角色。 */
function retainPromotionTrialClaims(incoming: SaveV1['data'], current: SaveV1['data']): SaveV1['data'] {
  const roster = incoming[SAVE_CHARACTERS_KEY];
  const local = current[SAVE_CHARACTERS_KEY];
  if (!isCharacterRosterV1(roster) || !isCharacterRosterV1(local)) return incoming;
  const claimed = new Set(local.filter(({ promotionTrialClaimed }) => promotionTrialClaimed).map(({ id }) => id));
  if (!claimed.size) return incoming;
  return {
    ...incoming,
    [SAVE_CHARACTERS_KEY]: roster.map((character) =>
      claimed.has(character.id) ? { ...character, promotionTrialClaimed: true as const } : character),
  };
}

/** 保留相容匯入會省略的新制裝備、符文與續玩資料。 */
function needsStandaloneBackup(source: SaveV1): boolean {
  const account = source.data[ACCOUNT_STASH_STORAGE_KEY];
  if (isAccountStashV1(account) && (
    account.runeFragments !== undefined || account.runes !== undefined || account.runeCatalog !== undefined ||
    account.runeRewardedRuns !== undefined || account.forgeDust !== undefined || account.forgeDustWeek !== undefined || account.inventory?.some((gear) =>
      gear.forge !== undefined || gear.affixPoolRules !== undefined || gear.refinement !== undefined || gear.qualityUpgrade !== undefined)
  )) return true;
  const characters = source.data[SAVE_CHARACTERS_KEY];
  if (isCharacterRosterV1(characters) && characters.some((character) =>
    character.forgeStageEligibility?.length || character.runeWordChoice !== undefined || character.promotionTrialClaimed ||
    character.inventory?.some((gear) => gear['forge'] !== undefined || gear['affixPoolRules'] !== undefined || gear['refinement'] !== undefined || gear['qualityUpgrade'] !== undefined))) return true;
  return Object.entries(source.data).some(([key, run]) =>
    key.startsWith('ro-survivors.run.v1.') && (!isRunSnapshotV1(run) || run.runId !== undefined ||
      run.forgeLoadout !== undefined || run.affixPoolRules !== undefined ||
      run.runLoot.some((gear) => gear['forge'] !== undefined || gear['affixPoolRules'] !== undefined || gear['refinement'] !== undefined || gear['qualityUpgrade'] !== undefined)));
}
