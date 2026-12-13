import { browserStorage, type StoragePort } from '@web/adapters/storage';
import { isProgressKey, type ProgressEntries, type ProgressKey } from '../model/progress-keys';
import { notifyProgressReplaced } from '../model/progress-revision';

/** 保留取代失敗原因及未能還原的項目錯誤。 */
export class ProgressReplacementError extends Error {
  override readonly name = 'ProgressReplacementError';

  /** 依還原結果標記原有進度是否可能不完整。 */
  constructor(
    cause: unknown,
    readonly rollbackErrors: readonly unknown[],
  ) {
    super(
      rollbackErrors.length
        ? '取代本機進度失敗，且無法完整還原原有資料。'
        : '取代本機進度失敗，已還原原有資料。',
      { cause },
    );
  }
}

/** 擷取可匯出的本機進度，保留原始字串。 */
export function readProgressEntries(storage: StoragePort = browserStorage): ProgressEntries {
  const entries = new Map<ProgressKey, string>();
  for (const key of storage.keys()) {
    if (!isProgressKey(key)) continue;
    const value = storage.read(key);
    if (value !== null) entries.set(key, value);
  }
  return entries;
}

/** 嘗試還原取代前的進度並收集失敗原因。 */
function rollbackProgress(
  storage: StoragePort,
  previous: ProgressEntries,
  touched: ReadonlySet<ProgressKey>,
): unknown[] {
  const errors: unknown[] = [];
  for (const key of touched) {
    try {
      storage.remove(key);
    } catch (error) {
      errors.push(error);
    }
  }
  for (const key of touched) {
    const value = previous.get(key);
    if (value === undefined) continue;
    try {
      storage.write(key, value);
    } catch (error) {
      errors.push(error);
    }
  }
  return errors;
}

/** 批次取代進度，失敗時嘗試還原原有資料。 */
export function replaceProgressEntries(
  entries: ProgressEntries,
  storage: StoragePort = browserStorage,
): boolean {
  const next = new Map(entries);
  for (const [key, value] of next) {
    if (!isProgressKey(key) || typeof value !== 'string') {
      throw new TypeError(`無效的本機進度項目：${key}`);
    }
  }

  const previous = readProgressEntries(storage);
  const keys = new Set([...previous.keys(), ...next.keys()]);
  const changed = [...keys].filter((key) => previous.get(key) !== next.get(key));
  if (changed.length === 0) return false;

  const touched = new Set<ProgressKey>();
  try {
    // 先移除舊值，讓新進度能使用釋出的儲存空間。
    for (const key of changed) {
      if (!previous.has(key)) continue;
      touched.add(key);
      storage.remove(key);
    }
    for (const key of changed) {
      const value = next.get(key);
      if (value === undefined) continue;
      touched.add(key);
      storage.write(key, value);
    }
  } catch (error) {
    throw new ProgressReplacementError(error, rollbackProgress(storage, previous, touched));
  }

  notifyProgressReplaced();
  return true;
}
