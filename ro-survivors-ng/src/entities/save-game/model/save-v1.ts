import { isProgressKey, type ProgressEntries, type ProgressKey } from './progress-keys';

export const MAX_SAVE_BYTES = 16 * 1024 * 1024;
export const SAVE_CHARACTERS_KEY = 'ro-survivors.characters.v1';

export interface SaveV1 {
  readonly format: 'ro-survivors-save';
  readonly version: 1;
  readonly exportedAt: string;
  readonly data: Readonly<Partial<Record<ProgressKey, unknown>>>;
}

export interface SaveValidators {
  readonly characters: (value: unknown) => boolean;
  readonly account: (value: unknown) => boolean;
  readonly run: (value: unknown) => boolean;
}

const unsafeKeys = new Set(['__proto__', 'constructor', 'prototype']);
export function parseSaveJson(raw: string): unknown {
  return JSON.parse(raw.replace(/^\uFEFF/, ''), (key, value: unknown) => {
    if (unsafeKeys.has(key)) throw new Error('存檔包含保留的資料鍵。');
    return value;
  });
}

export function isSaveRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validateEntry(key: ProgressKey, value: unknown, rules: SaveValidators): boolean {
  switch (key) {
    case SAVE_CHARACTERS_KEY:
      return rules.characters(value);
    case 'ro-survivors.account.v1':
      return rules.account(value);
    case 'ro-survivors.pets.v1':
      return isSaveRecord(value) && isSaveRecord(value['pets']);
    case 'ro-survivors.achievements.v1':
      return isSaveRecord(value);
    case 'ro-survivors.cosmetics.v1':
      return isSaveRecord(value) && Array.isArray(value['owned']) && isSaveRecord(value['worn']);
    default:
      return key.startsWith('ro-survivors.run.v1.')
        ? rules.run(value)
        : Array.isArray(value) && value.every((stage) => typeof stage === 'string');
  }
}

// 欄位與驗證行為對應原作 save-transfer.js 的 makeSave() 與 readSave()。
export function parseSaveV1(raw: string, rules: SaveValidators): SaveV1 {
  if (new TextEncoder().encode(raw).length > MAX_SAVE_BYTES) throw new Error('存檔超出大小限制。');
  const save = parseSaveJson(raw);
  if (
    !isSaveRecord(save) ||
    save['format'] !== 'ro-survivors-save' ||
    save['version'] !== 1 ||
    typeof save['exportedAt'] !== 'string' ||
    !Number.isFinite(Date.parse(save['exportedAt'])) ||
    !isSaveRecord(save['data']) ||
    !Object.hasOwn(save['data'], SAVE_CHARACTERS_KEY) ||
    !Object.entries(save['data']).every(
      ([key, value]) => isProgressKey(key) && validateEntry(key, value, rules),
    )
  ) {
    throw new Error('存檔格式無效。');
  }
  return {
    format: save['format'],
    version: save['version'],
    exportedAt: save['exportedAt'],
    data: save['data'],
  };
}

export function createSaveV1(entries: ProgressEntries, exportedAt: Date): SaveV1 {
  const data: Partial<Record<ProgressKey, unknown>> = {};
  for (const [key, value] of entries) {
    if (!isProgressKey(key)) throw new Error('存檔資料鍵無效。');
    data[key] = parseSaveJson(value);
  }
  data[SAVE_CHARACTERS_KEY] ??= [];
  return { format: 'ro-survivors-save', version: 1, exportedAt: exportedAt.toISOString(), data };
}

export function serializeSaveV1(save: SaveV1): string {
  return JSON.stringify(save, null, 2);
}

export function saveV1Entries(save: SaveV1): ProgressEntries {
  const entries = new Map<ProgressKey, string>();
  for (const [key, value] of Object.entries(save.data)) {
    if (!isProgressKey(key)) throw new Error('存檔資料鍵無效。');
    entries.set(key, JSON.stringify(value));
  }
  return entries;
}

export function saveV1Filename(save: SaveV1, purpose: 'save' | 'backup'): string {
  return `ro-survivors-${purpose}-${new Date(save.exportedAt).toISOString().replace(/[:.]/g, '-')}.json`;
}
