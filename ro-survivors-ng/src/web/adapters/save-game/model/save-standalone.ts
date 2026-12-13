import {
  MAX_SAVE_BYTES, isSaveRecord, parseSaveJson, parseSaveV1, type SaveV1, type SaveValidators,
} from './save-v1';

/** 單機備份使用獨立格式。進度保留新制裝備欄位及候選。 */
export interface StandaloneSave {
  readonly format: 'ro-survivors-standalone';
  readonly version: 2;
  readonly exportedAt: SaveV1['exportedAt'];
  readonly data: SaveV1['data'];
}

/** 目前支援的兩種遊戲存檔。 */
export type GameSave = SaveV1 | StandaloneSave;

/** 以未投影的本機進度建立單機備份。 */
export function createStandaloneSave(source: SaveV1): StandaloneSave {
  return { format: 'ro-survivors-standalone', version: 2, exportedAt: source.exportedAt, data: source.data };
}

/** 驗證單機版封套，沿用原作進度鍵及資料驗證。 */
export function parseStandaloneSave(raw: string, rules: SaveValidators): StandaloneSave | undefined {
  if (new TextEncoder().encode(raw).length > MAX_SAVE_BYTES) throw new Error('存檔超出大小限制。');
  const backup = parseSaveJson(raw);
  if (!isSaveRecord(backup) || backup['format'] !== 'ro-survivors-standalone') return undefined;
  if (backup['version'] !== 2) throw new Error('單機存檔版本無效。');
  const validated = parseSaveV1(JSON.stringify({ ...backup, format: 'ro-survivors-save', version: 1 }), rules);
  return createStandaloneSave(validated);
}
