import { describe, expect, it } from 'vitest';
import { SAVE_CHARACTERS_KEY } from '../save-v1';
import { makeSnapshot, readSnapshot, recentSnapshots, SnapshotReason, type SaveSnapshot } from './history.rules';

/** 建立兩個鍵順序可變的測試進度，模擬瀏覽器重新列舉儲存鍵。 */
function snapshot(kafra: number, time: number, reversed = false): SaveSnapshot {
  const entries = new Map([
    [SAVE_CHARACTERS_KEY, '[]'],
    ['ro-survivors.account.v1', JSON.stringify({ kafra })],
  ] as const);
  return makeSnapshot(reversed ? new Map([...entries].reverse()) : entries, new Date(time), SnapshotReason.Manual);
}

describe('本機存檔紀錄', () => {
  it('忽略時間、來源與進度鍵順序，重複內容移到最新位置，第四份才淘汰最舊紀錄', () => {
    const first = snapshot(1, 1);
    const second = snapshot(2, 2);
    const third = snapshot(3, 3);
    const repeated = { ...snapshot(1, 4, true), reason: SnapshotReason.Import };
    const rows = recentSnapshots([third, second, first], repeated);
    expect(rows).toEqual([repeated, third, second]);
    expect(recentSnapshots(rows, snapshot(4, 5))).toEqual([snapshot(4, 5), repeated, third]);
    expect(readSnapshot(repeated).data).toEqual(readSnapshot(first).data);
  });

  it('個別壞檔及未知版本不會遮住良好紀錄，拒絕覆寫未知的資料庫結構', () => {
    const ok = snapshot(1, 1);
    const future = { ...ok, version: 3 };
    expect(recentSnapshots([null, future, { ...ok, content: '{}' }, ok])).toEqual([ok]);
    expect(() => recentSnapshots({}, ok)).toThrow();
    expect(() => makeSnapshot(new Map([[SAVE_CHARACTERS_KEY, '{}']]), new Date(), SnapshotReason.Restore)).toThrow();
  });
});
