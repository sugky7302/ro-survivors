/** 保留尚未由裝備領域解讀的實例欄位。 */
type JsonRecord = Record<string, unknown>;

/** 保存入場裝備識別碼與實例。舊紀錄的符文之語欄位會被忽略。由消費端解讀實例內容。 */
export interface LoadoutRecord {
  readonly equipped: Readonly<Record<string, string>>;
  readonly gear: readonly JsonRecord[];
}

/** 判斷儲存值能否當作鍵值記錄使用。 */
function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 驗證入場實例的格式與參照完整性。 */
export function isLoadoutRecord(value: unknown): value is LoadoutRecord {
  if (!isRecord(value)) return false;
  const equipped = value['equipped'];
  const gear = value['gear'];
  if (!isRecord(equipped) || !Array.isArray(gear) || !gear.every(isRecord)) return false;
  const uids = new Set(gear.map((entry) => entry['uid']));
  if (uids.size !== gear.length || !Object.values(equipped).every((uid) => typeof uid === 'string' && uids.has(uid))) {
    return false;
  }
  return true;
}
