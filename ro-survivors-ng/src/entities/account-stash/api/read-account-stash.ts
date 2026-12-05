import type { StoragePort } from '@shared/lib/storage';
import {
  ACCOUNT_STASH_STORAGE_KEY,
  isAccountStashV1,
  migrateLegacyStash,
  normalizeAccountStash,
} from '../model/account-stash';
import type { AccountStash, LegacyStashOwner } from '../model/account-stash';

export function readAccountStash(
  storage: StoragePort,
  legacy: readonly LegacyStashOwner[] = [],
): AccountStash {
  const raw = storage.read(ACCOUNT_STASH_STORAGE_KEY);
  if (raw === null) return migrateLegacyStash(legacy);
  const value: unknown = JSON.parse(raw);
  if (!isAccountStashV1(value)) throw new Error('帳號倉庫資料無效。');
  return normalizeAccountStash(value);
}
