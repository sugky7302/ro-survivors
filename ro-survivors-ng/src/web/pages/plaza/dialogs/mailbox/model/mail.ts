import type { StoragePort } from '@web/adapters/storage';
import { NG_RELEASE_IDS } from '@web/ui/read-changelog';

/** 郵差的已讀狀態。單機版本機鍵，不屬於原作進度白名單，匯出檔不包含它。 */
export const MAIL_STORAGE_KEY = 'ro-survivors.mail.v1';

/** 郵差自己的信。其餘信件直接使用更新公告，不另存第二份內容。 */
export const WELCOME_LETTER_ID = 'welcome';

/** 依顯示順序排列的全部公開信識別碼。 */
export const LETTER_IDS: readonly string[] = [...NG_RELEASE_IDS, WELCOME_LETTER_ID];

/** 讀取已讀的信件。資料毀損或儲存空間不可用時視為全部未讀。 */
export function readMailIds(storage: StoragePort): ReadonlySet<string> {
  try {
    const saved: unknown = JSON.parse(storage.read(MAIL_STORAGE_KEY) ?? '[]');
    return new Set(Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : []);
  } catch {
    return new Set();
  }
}

/** 記錄一封已讀信件並回傳新的已讀集合。寫入失敗時本次仍視為已讀。 */
export function markMailRead(storage: StoragePort, read: ReadonlySet<string>, id: string): ReadonlySet<string> {
  if (read.has(id)) return read;
  const next = new Set(read).add(id);
  try {
    storage.write(MAIL_STORAGE_KEY, JSON.stringify([...next]));
  } catch {
    // 無法儲存時仍可讀信。
  }
  return next;
}

/** 是否還有未讀的公開信。同一份存檔的角色共用狀態。 */
export function hasUnreadMail(storage: StoragePort): boolean {
  const read = readMailIds(storage);
  return LETTER_IDS.some(id => !read.has(id));
}
