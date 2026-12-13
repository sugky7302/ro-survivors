import { describe, expect, it } from 'vitest';
import { checkSaveSize, MAX_SAVE_BYTES, SAVE_CHARACTERS_KEY } from '../save-v1';
import { createFullTransferSave, prepareTransfer, readTransferSave } from './transfer-save';

describe('單機存檔轉換', () => {
  it('以 UTF-8 位元組計算上限，包含成對及單獨的代理字元', () => {
    const text = '界'.repeat(Math.floor((MAX_SAVE_BYTES - 7) / 3)) + '𠮷\ud800';
    expect(() => checkSaveSize(text)).not.toThrow();
    expect(() => checkSaveSize(text + 'x')).toThrow('存檔超出大小限制');
  });

  it('完整備份可在無瀏覽器時重讀，替換資料不動到原始輸入', () => {
    const now = new Date(0);
    const entries = new Map([[SAVE_CHARACTERS_KEY, '[]']] as const);
    const backup = createFullTransferSave(entries, now);
    const save = readTransferSave(JSON.stringify(backup));
    const prepared = prepareTransfer(entries, save, now);
    expect(save).toEqual(backup);
    expect(prepared.replacement).toEqual(entries);
    expect(prepared.replacement).not.toBe(entries);
    expect(prepared.backup.version).toBe(1);
  });

  it('拒絕巢狀保留鍵與超出進度清單的資料', () => {
    expect(() => readTransferSave('{"data":{"__proto__":{}}}')).toThrow('保留的資料鍵');
    const backup = createFullTransferSave(new Map(), new Date(0));
    expect(() => readTransferSave(JSON.stringify({ ...backup, data: { ...backup.data, unknown: 1 } }))).toThrow();
  });
});
