/**
 * 自動備份的純規則：檔名、每日檔保留 7 天、內容未變不寫。
 * 檔名規格由使用者 2026-12-08 指定：`ro-survivors-save-latest.json` 覆寫，
 * `ro-survivors-save-YYYY-MM-DD.json` 每天一份，只留最近 7 天。
 */

export const BACKUP_LATEST_FILE = 'ro-survivors-save-latest.json';
export const BACKUP_DAILY_PREFIX = 'ro-survivors-save-';
export const BACKUP_KEEP_DAYS = 7;

const DAILY_PATTERN = /^ro-survivors-save-(\d{4})-(\d{2})-(\d{2})\.json$/;

/** 以本地時區取 `YYYY-MM-DD`（使用者看到的日期與檔案一致）。 */
export function backupDateKey(now: Date): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** 每日備份檔名。 */
export function dailyBackupFileName(now: Date): string {
  return `${BACKUP_DAILY_PREFIX}${backupDateKey(now)}.json`;
}

/** 從每日檔名取出日期 key；不是每日檔回傳 null。 */
export function dailyBackupDateKey(fileName: string): string | null {
  const match = DAILY_PATTERN.exec(fileName);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
}

/**
 * 回傳應該刪除的每日檔（保留最近 `keep` 天，含今天）。
 * 只考慮符合 `ro-survivors-save-YYYY-MM-DD.json` 的檔案；`latest` 與其他檔案不動。
 */
export function expiredDailyBackups(
  fileNames: readonly string[],
  now: Date,
  keep: number = BACKUP_KEEP_DAYS,
): readonly string[] {
  const today = backupDateKey(now);
  const daily = fileNames
    .map((name) => ({ name, key: dailyBackupDateKey(name) }))
    .filter((entry): entry is { name: string; key: string } => entry.key !== null)
    .sort((left, right) => (left.key < right.key ? 1 : left.key > right.key ? -1 : 0));
  const keepKeys = new Set<string>([today]);
  for (const entry of daily) {
    if (keepKeys.size >= keep) break;
    keepKeys.add(entry.key);
  }
  return daily.filter((entry) => !keepKeys.has(entry.key)).map((entry) => entry.name);
}

/** 內容與上次備份相同就不寫檔。 */
export function shouldWriteBackup(serialized: string, lastSerialized: string | null): boolean {
  return serialized !== lastSerialized;
}
