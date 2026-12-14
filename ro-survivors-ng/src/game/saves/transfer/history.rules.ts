import type { ProgressEntries } from '../progress-keys';
import type { StandaloneSave } from '../save-standalone';
import { checkSaveSize, isSaveRecord } from '../save-v1';
import { createFullTransferSave, readTransferSave } from './transfer-save';

/** 標示紀錄來自手動備份、匯入前或還原前。 */
export const SnapshotReason = { Manual: 'manual', Import: 'import', Restore: 'restore' } as const;
/** 供本機歷史紀錄選擇說明文字。 */
export type SnapshotReason = (typeof SnapshotReason)[keyof typeof SnapshotReason];

/** 內容不含時間與來源，重複備份同一份進度只更新時間與排序。 */
export interface SaveSnapshot {
  readonly savedAt: string;
  readonly reason: SnapshotReason;
  readonly content: string;
  readonly version: StandaloneSave['version'];
}

/** 依固定的進度鍵順序建立完整備份，拒絕無法重新匯入的本機進度。 */
export function makeSnapshot(entries: ProgressEntries, now: Date, reason: SnapshotReason): SaveSnapshot {
  const sorted = new Map([...entries].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
  const save = createFullTransferSave(sorted, now);
  const row = { savedAt: save.exportedAt, reason, content: JSON.stringify(save.data), version: save.version };
  readSnapshot(row);
  return row;
}

/** 用完整匯入規則重新檢查資料庫中的紀錄。損壞或版本過新的紀錄不可套用。 */
export function readSnapshot(row: SaveSnapshot): StandaloneSave {
  checkSaveSize(row.content);
  const save = readTransferSave(JSON.stringify({
    format: 'ro-survivors-standalone', version: row.version, exportedAt: row.savedAt, data: JSON.parse(row.content),
  }));
  if (save.version !== 2) throw new Error('不支援此備份版本。');
  return save;
}

/** 以最近寫入順序保留三份不同內容。損壞的個別紀錄不影響其他紀錄。 */
export function recentSnapshots(previous: unknown, newest?: SaveSnapshot): SaveSnapshot[] {
  if (previous === undefined) previous = [];
  if (!Array.isArray(previous)) throw new Error('存檔紀錄格式無效。');
  const rows: SaveSnapshot[] = newest ? [newest] : [];
  for (const row of previous) {
    if (!isSaveRecord(row)) continue;
    const { savedAt, content, version, reason } = row;
    if (typeof content !== 'string' || typeof savedAt !== 'string' || version !== 2 ||
      (reason !== SnapshotReason.Import && reason !== SnapshotReason.Manual && reason !== SnapshotReason.Restore) ||
      rows.some(item => item.content === content)) continue;
    const snapshot: SaveSnapshot = { savedAt, content, version, reason };
    try {
      readSnapshot(snapshot);
    } catch {
      continue;
    }
    rows.push(snapshot);
    if (rows.length === 3) break;
  }
  return rows;
}
