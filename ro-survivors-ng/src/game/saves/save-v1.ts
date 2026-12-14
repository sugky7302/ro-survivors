import { isProgressKey, type ProgressEntries, type ProgressKey } from './progress-keys';

export const MAX_SAVE_BYTES = 16 * 1024 * 1024;
export const SAVE_CHARACTERS_KEY = 'ro-survivors.characters.v1';

/** 描述第一版匯出存檔的資料格式。 */
export interface SaveV1 {
  readonly format: 'ro-survivors-save';
  readonly version: 1;
  readonly exportedAt: string;
  readonly data: Readonly<Partial<Record<ProgressKey, unknown>>>;
}

/** 提供各類進度在匯入前使用的驗證規則。 */
export interface SaveValidators {
  readonly characters: (value: unknown) => boolean;
  readonly account: (value: unknown) => boolean;
  readonly run: (value: unknown) => boolean;
}

/**
 * 解析前限制 UTF-8 大小，避免為整份存檔再配置位元組陣列。
 * 逐一讀取碼點，未配對代理字元按替代字元計為三個位元組。
 */
export function checkSaveSize(raw: string): void {
  if (raw.length > MAX_SAVE_BYTES) throw new Error('存檔超出大小限制。');
  if (raw.length <= Math.floor(MAX_SAVE_BYTES / 3)) return;
  let bytes = 0;
  for (const char of raw) {
    const code = char.codePointAt(0)!;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    if (bytes > MAX_SAVE_BYTES) throw new Error('存檔超出大小限制。');
  }
}

const unsafeKeys = new Set(['__proto__', 'constructor', 'prototype']);
/** 解析外部存檔內容，供格式驗證使用。 */
export function parseSaveJson(raw: string): unknown {
  return JSON.parse(raw.replace(/^\uFEFF/, ''), (key, value: unknown) => {
    if (unsafeKeys.has(key)) throw new Error('存檔包含保留的資料鍵。');
    return value;
  });
}

/** 排除不能按欄位讀取的存檔資料。 */
export function isSaveRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** 依進度鍵檢查單筆匯入內容。 */
function validateEntry(key: ProgressKey, value: unknown, rules: SaveValidators): boolean {
  switch (key) {
    case SAVE_CHARACTERS_KEY:
      return rules.characters(value);
    case 'ro-survivors.presets.v1':
      return isSaveRecord(value) && Object.values(value).every(slots => Array.isArray(slots) &&
        slots.every(slot => slot === null || (isSaveRecord(slot) && isSaveRecord(slot['data']) && slot['data']['v'] === 1)));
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
/** 驗證第一版存檔後再交給進度替換流程。 */
export function parseSaveV1(raw: string, rules: SaveValidators): SaveV1 {
  checkSaveSize(raw);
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

/** 以指定時間與進度建立可攜存檔。 */
export function createSaveV1(entries: ProgressEntries, exportedAt: Date): SaveV1 {
  const data: Partial<Record<ProgressKey, unknown>> = {};
  for (const [key, value] of entries) {
    if (!isProgressKey(key)) throw new Error('存檔資料鍵無效。');
    data[key] = parseSaveJson(value);
  }
  data[SAVE_CHARACTERS_KEY] ??= [];
  return { format: 'ro-survivors-save', version: 1, exportedAt: exportedAt.toISOString(), data };
}

/** 產生手動匯出和自動備份共用的存檔文字。 */
export function serializeSaveV1(save: SaveV1): string {
  return JSON.stringify(save, null, 2);
}

/** 將已驗證的存檔還原為本機進度項目。 */
export function saveV1Entries(save: SaveV1): ProgressEntries {
  const entries = new Map<ProgressKey, string>();
  for (const [key, value] of Object.entries(save.data)) {
    if (!isProgressKey(key)) throw new Error('存檔資料鍵無效。');
    entries.set(key, JSON.stringify(value));
  }
  return entries;
}

/** 依備份時間產生匯出檔名。 */
export function saveV1Filename(save: SaveV1, purpose: 'save' | 'backup'): string {
  return `ro-survivors-${purpose}-${new Date(save.exportedAt).toISOString().replace(/[:.]/g, '-')}.json`;
}
