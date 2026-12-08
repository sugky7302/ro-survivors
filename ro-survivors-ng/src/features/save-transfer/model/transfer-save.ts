import { ACCOUNT_STASH_STORAGE_KEY, isAccountStashV1 } from '@entities/account-stash';
import { ACHIEVEMENT_STORAGE_KEY, progressionDyes } from '@entities/achievement';
import { isCharacterRosterV1, migrateStandalonePromotion } from '@entities/character';
import { TOWER_DYE_REWARDS } from '@entities/cosmetics';
import { readForgeState } from '@entities/item';
import { isRunSnapshotV1 } from '@entities/run-session';
import {
  createSaveV1,
  isSaveRecord,
  parseSaveV1,
  readProgressEntries,
  saveV1Entries,
  replaceProgressEntries,
  SAVE_CHARACTERS_KEY,
} from '@entities/save-game';
import { bestClearedTowerFloor } from '@entities/tower';
import type { SaveV1, SaveValidators } from '@entities/save-game';
import type { StoragePort } from '@shared/lib/storage';

export const gameSaveValidators: SaveValidators = {
  characters: isCharacterRosterV1,
  account: isAccountStashV1,
  run: isRunSnapshotV1,
};

/** 在 v1 封套內更新舊式二轉角色與染色獎勵，保留其餘進度欄位。 */
function migrateTransferProgress(save: SaveV1): SaveV1 {
  const roster = save.data[SAVE_CHARACTERS_KEY];
  if (!isCharacterRosterV1(roster)) return save;
  const data = { ...save.data, [SAVE_CHARACTERS_KEY]: roster.map(migrateStandalonePromotion) };
  const stored = data[ACHIEVEMENT_STORAGE_KEY];
  const achievements = isSaveRecord(stored) ? stored : {};
  const best = bestClearedTowerFloor(roster);
  const towerDyes = TOWER_DYE_REWARDS.filter(({ floor }) => floor <= best).map(({ name }) => name);
  const dyes = [...new Set([...progressionDyes(achievements['dyes'], roster), ...towerDyes])];
  if (dyes.length || Array.isArray(achievements['dyes'])) data[ACHIEVEMENT_STORAGE_KEY] = { ...achievements, dyes };
  return { ...save, data };
}

/** 驗證匯入的 v1 封套，並將二轉角色轉成原作單機格式。 */
export function readTransferSave(raw: string): SaveV1 {
  return migrateTransferProgress(parseSaveV1(raw, gameSaveValidators));
}

/** 通知匯出畫面先完成已支付的升階選詞。 */
export class PendingForgeExportError extends Error {}

/** 以原作單機格式匯出。玩家必須先完成已支付的升階選詞。 */
export function createTransferSave(storage: StoragePort, now: Date): SaveV1 {
  const save = migrateTransferProgress(createSaveV1(readProgressEntries(storage), now));
  const stash = save.data[ACCOUNT_STASH_STORAGE_KEY];
  if (isAccountStashV1(stash) && stash.inventory?.some((gear) => readForgeState(gear)?.pending)) {
    throw new PendingForgeExportError();
  }
  return save;
}

/** 先下載相容的備份，再以同一筆操作替換進度。替換失敗時還原原有資料。 */
export function transferBackup(
  storage: StoragePort,
  save: SaveV1,
  now: Date,
  downloadBackup: (backup: SaveV1) => void,
): void {
  const backup = migrateTransferProgress(createSaveV1(readProgressEntries(storage), now));
  downloadBackup(backup);
  replaceProgressEntries(saveV1Entries(migrateTransferProgress(save)), storage);
}
