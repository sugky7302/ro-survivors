import {
  createFullTransferSave as createFull, prepareTransfer, previewTransferSave as preview,
} from '@game/inventory';
import type { GameSave, SaveV1, StandaloneSave } from '@game';
import { readProgressEntries, replaceProgressEntries } from '@web/adapters/save-game';
import type { StoragePort } from '@web/adapters/storage';

export { PendingForgeExportError, gameSaveValidators, readTransferSave } from '@game/inventory';

/** 以同一次讀取的進度產生相容存檔及轉換差異。 */
export function previewTransferSave(storage: StoragePort, now: Date) {
  return preview(readProgressEntries(storage), now);
}

/** 匯出第一版格式。已付費的選詞須先完成。 */
export function createTransferSave(storage: StoragePort, now: Date): SaveV1 {
  return previewTransferSave(storage, now).save;
}

/** 匯出含待選詞條和單機進度的完整備份。 */
export function createFullTransferSave(storage: StoragePort, now: Date): StandaloneSave {
  return createFull(readProgressEntries(storage), now);
}

/** 先下載匯入前的備份，下載失敗時不得覆寫進度。 */
export function transferBackup(
  storage: StoragePort, save: GameSave, now: Date, downloadBackup: (backup: GameSave) => void,
): void {
  const { backup, replacement } = prepareTransfer(readProgressEntries(storage), save, now);
  downloadBackup(backup);
  replaceProgressEntries(replacement, storage);
}
