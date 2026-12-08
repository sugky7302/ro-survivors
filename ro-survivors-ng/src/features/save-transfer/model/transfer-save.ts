import { isAccountStashV1 } from '@entities/account-stash';
import { isCharacterRosterV1, migrateStandalonePromotion } from '@entities/character';
import { isRunSnapshotV1 } from '@entities/run-session';
import {
  createSaveV1,
  parseSaveV1,
  readProgressEntries,
  saveV1Entries,
  replaceProgressEntries,
  SAVE_CHARACTERS_KEY,
} from '@entities/save-game';
import type { SaveV1, SaveValidators } from '@entities/save-game';
import type { StoragePort } from '@shared/lib/storage';

export const gameSaveValidators: SaveValidators = {
  characters: isCharacterRosterV1,
  account: isAccountStashV1,
  run: isRunSnapshotV1,
};

/** 在 v1 封套內更新舊式二轉角色。關卡快照與帳號進度沿用來源資料。 */
function migrateTransferRoster(save: SaveV1): SaveV1 {
  const roster = save.data[SAVE_CHARACTERS_KEY];
  if (!isCharacterRosterV1(roster)) return save;
  return { ...save, data: { ...save.data, [SAVE_CHARACTERS_KEY]: roster.map(migrateStandalonePromotion) } };
}

/** 驗證匯入的 v1 封套，並將二轉角色轉成原作單機格式。 */
export function readTransferSave(raw: string): SaveV1 {
  return migrateTransferRoster(parseSaveV1(raw, gameSaveValidators));
}

/** 以原作單機格式匯出角色和其他 v1 進度。 */
export function createTransferSave(storage: StoragePort, now: Date): SaveV1 {
  return migrateTransferRoster(createSaveV1(readProgressEntries(storage), now));
}

/** 先下載相容的備份，再以同一筆操作替換進度。替換失敗時還原原有資料。 */
export function transferBackup(
  storage: StoragePort,
  save: SaveV1,
  now: Date,
  downloadBackup: (backup: SaveV1) => void,
): void {
  const backup = createTransferSave(storage, now);
  downloadBackup(backup);
  replaceProgressEntries(saveV1Entries(migrateTransferRoster(save)), storage);
}
