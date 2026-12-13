import type { StoragePort } from './browser-storage';

/** 本機設定使用的 JSON 物件，讀取者須個別驗證欄位。 */
export type JsonRecord = Record<string, unknown>;

/** 缺值或格式錯誤時回傳空值，存取權限錯誤交由呼叫端處理。 */
export function readJsonRecord(storage: StoragePort, key: string): JsonRecord | null {
  const raw = storage.read(key);
  if (raw === null) return null;

  try {
    const value: unknown = JSON.parse(raw);
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      return value as JsonRecord;
    }
    return null;
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
}

/** 只替換指定的頂層欄位，保留同一儲存鍵下的其他偏好。 */
export function patchJsonRecord(storage: StoragePort, key: string, patch: JsonRecord): void {
  const current = readJsonRecord(storage, key);
  storage.write(key, JSON.stringify({ ...current, ...patch }));
}
