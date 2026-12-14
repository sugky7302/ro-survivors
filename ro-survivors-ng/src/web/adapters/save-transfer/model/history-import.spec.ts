import { describe, expect, it, vi } from 'vitest';
import { SAVE_CHARACTERS_KEY } from '@game';
import { readSnapshot, SnapshotReason, type SaveSnapshot } from '@game/inventory';
import { BackupIncomplete, importWithHistory, readTransferSave } from '../index';
import legacy from '../test-data/original-browser-export.json';

const account = 'ro-survivors.account.v1';
const incoming = readTransferSave(JSON.stringify(legacy));

/** 用獨立資料模擬備份交易、跨分頁寫入及下載。 */
function fixture() {
  const entries = new Map([[SAVE_CHARACTERS_KEY, '[]'], [account, '{"kafra":12}'], ['settings', 'local']]);
  const storage = {
    keys: () => [...entries.keys()],
    read: (key: string) => entries.get(key) ?? null,
    write: vi.fn((key: string, value: string) => { entries.set(key, value); }),
    remove: vi.fn((key: string) => { entries.delete(key); }),
  };
  const history = { recent: vi.fn(async (snapshot?: SaveSnapshot) => snapshot ? [snapshot] : []) };
  const options = { active: vi.fn(() => true), reason: SnapshotReason.Import, download: vi.fn() } as const;
  return { storage, entries, history, options };
}

describe('取代進度前的備份', () => {
  it('等到歷史交易完成才下載，且新紀錄能還原完整原進度', async () => {
    const { storage, entries, history, options } = fixture();
    const pending = importWithHistory(storage, history, incoming, options);
    expect(options.download).not.toHaveBeenCalled();
    expect(storage.write).not.toHaveBeenCalled();
    await pending;
    const saved = history.recent.mock.calls[0][0]!;
    expect(saved.reason).toBe(SnapshotReason.Import);
    expect(readSnapshot(saved).data).toEqual({ [account]: { kafra: 12 }, [SAVE_CHARACTERS_KEY]: [] });
    expect(entries.get(SAVE_CHARACTERS_KEY)).toContain('Legacy Marina');
    expect(entries.get('settings')).toBe('local');
    await importWithHistory(storage, history, readSnapshot(saved), { ...options, reason: SnapshotReason.Restore });
    expect(history.recent.mock.calls[1][0]?.reason).toBe(SnapshotReason.Restore);
    expect(entries.get(account)).toBe('{"kafra":12}');
    expect(entries.get(SAVE_CHARACTERS_KEY)).toBe('[]');
  });

  it.each(['資料庫中止', '資料變更', '離開畫面', '本機資料損壞'])('%s 時不下載、不取代', async cause => {
    const { storage, entries, history, options } = fixture();
    if (cause === '資料庫中止') history.recent.mockRejectedValueOnce(new Error('交易中止'));
    if (cause === '離開畫面') options.active.mockReturnValue(false);
    if (cause === '本機資料損壞') entries.set(account, '{');
    const pending = importWithHistory(storage, history, incoming, options);
    if (cause === '資料變更') entries.set(account, '{"kafra":77}');
    await expect(pending).rejects.toBeInstanceOf(BackupIncomplete);
    expect(storage.write).not.toHaveBeenCalled();
    expect(storage.remove).not.toHaveBeenCalled();
    expect(options.download).not.toHaveBeenCalled();
  });

  it('檔案備份啟動失敗也不取代進度', async () => {
    const { storage, history, options } = fixture();
    options.download.mockImplementation(() => { throw new Error('無法下載'); });
    await expect(importWithHistory(storage, history, incoming, options)).rejects.toThrow('無法下載');
    expect(storage.write).not.toHaveBeenCalled();
    expect(storage.remove).not.toHaveBeenCalled();
  });
});
