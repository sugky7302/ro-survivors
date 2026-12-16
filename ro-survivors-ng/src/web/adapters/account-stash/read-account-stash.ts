import type { StoragePort } from '@web/adapters/storage';
import {
  ACCOUNT_STASH_STORAGE_KEY, convertLegacyAccountZeny, isAccountStashV1, migrateForgeRefinements,
  migrateLegacyStash, normalizeAccountStash,
} from '@game/inventory';
import type { AccountStash, AccountStashV1, LegacyStashOwner, LegacyZenyNotice } from '@game/inventory';

/** 驗證原始倉庫。不存在時由呼叫端決定是否補入舊角色裝備。 */
function readSavedAccountStash(storage: StoragePort): AccountStashV1 | undefined {
  const raw = storage.read(ACCOUNT_STASH_STORAGE_KEY);
  if (raw === null) return undefined;
  const value: unknown = JSON.parse(raw);
  if (!isAccountStashV1(value)) throw new Error('帳號倉庫資料無效。');
  return value;
}

/** 讀取共用倉庫。舊貨幣轉換與精煉補償須和原資料在同一筆儲存中更新。 */
export function readAccountStash(
  storage: StoragePort,
  legacy: readonly LegacyStashOwner[] = [],
): AccountStash {
  const saved = readSavedAccountStash(storage);
  if (!saved) {
    // 第一次建立角色時才隨角色一併寫入版本。既有角色可能仍有舊裝備等待轉換。
    if (!legacy.length) return normalizeAccountStash({ expeditionVersion: 2 });
    const stock = migrateLegacyStash(legacy);
    const migrated = migrateForgeRefinements(stock);
    if (migrated !== stock) storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify(migrated));
    return migrated;
  }
  const migrated = migrateForgeRefinements(convertLegacyAccountZeny(saved));
  if (migrated !== saved) storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify(migrated));
  return normalizeAccountStash(migrated);
}

/** 進入遊戲時領取轉換通知。若無法儲存確認，保留原資料並留待下次重試。 */
export function takeLegacyZenyNotice(storage: StoragePort): LegacyZenyNotice | undefined {
  const saved = readSavedAccountStash(storage);
  if (!saved) return undefined;
  const { legacyZenyNotice, ...migrated } = convertLegacyAccountZeny(saved);
  if (legacyZenyNotice) storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify(migrated));
  return legacyZenyNotice;
}
