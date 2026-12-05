import type { StoragePort } from './browser-storage';

export type JsonRecord = Record<string, unknown>;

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

export function patchJsonRecord(storage: StoragePort, key: string, patch: JsonRecord): void {
  const current = readJsonRecord(storage, key);
  storage.write(key, JSON.stringify({ ...current, ...patch }));
}
