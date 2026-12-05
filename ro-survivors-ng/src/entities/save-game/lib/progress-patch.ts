import type { StoragePort } from '@shared/lib/storage';
import type { ProgressKey } from '../model/progress-keys';
import { readProgressEntries, replaceProgressEntries } from './replace-progress';

export function readProgressValue(storage: StoragePort, key: ProgressKey): unknown {
  const raw = storage.read(key);
  return raw === null ? undefined : JSON.parse(raw);
}

/** 將同一個操作涉及的進度鍵一起提交。 */
export function patchProgressValues(
  storage: StoragePort,
  values: ReadonlyMap<ProgressKey, unknown>,
): boolean {
  const entries = new Map(readProgressEntries(storage));
  for (const [key, value] of values) {
    entries.set(key, JSON.stringify(value));
  }
  return replaceProgressEntries(entries, storage);
}
