import { SaveHistory } from './model/save-history';
import {
  createFullTransferSave as createFull, makeSnapshot, prepareTransfer, previewTransferSave as preview, SnapshotReason,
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

export { compressSave, decodeSaveCode } from './model/save-code';
export { SaveHistory };

/** 保護匯入及還原時的寫入順序，並區分手動備份與匯入前備份。 */
export interface ImportOptions {
  readonly reason: typeof SnapshotReason.Import | typeof SnapshotReason.Restore;
  readonly active: () => boolean;
  readonly download: (backup: GameSave) => void;
}

/** 建立可立即預覽的完整本機紀錄。備份不會觸發進度更新通知。 */
export function saveManualSnapshot(storage: StoragePort, history: SaveHistory) {
  return history.recent(makeSnapshot(readProgressEntries(storage), new Date(), SnapshotReason.Manual));
}

/** 交易未提交或備份期間進度已改變時，不得寫入。 */
export class BackupIncomplete extends Error {}

/** 先保存完整紀錄，再同步下載檔案並取代進度。等待期間離開選角或進度有異動便取消。 */
export async function importWithHistory(
  storage: StoragePort, history: SaveHistory, save: GameSave, options: ImportOptions,
): Promise<void> {
  const now = new Date();
  try {
    const original = readProgressEntries(storage);
    await history.recent(makeSnapshot(original, now, options.reason));
    const current = readProgressEntries(storage);
    if (!options.active() || original.size !== current.size ||
      [...original].some(([key, value]) => current.get(key) !== value)) {
      throw new Error('備份期間進度已改變。');
    }
  } catch (cause) {
    throw new BackupIncomplete('無法確認原進度的備份。', { cause });
  }
  transferBackup(storage, save, now, options.download);
}
