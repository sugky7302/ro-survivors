import { describe, expect, it } from 'vitest';
import type { StoragePort } from '@shared/lib/storage';
import { nextBattleSpeed, readCompactDrops, writeCompactDrops } from './battle-shortcuts';
import { runBattleSteps } from '@widgets/battle-arena';

describe('一般單機戰鬥快捷設定', () => {
  it('依序循環 1／2／3 倍速', () => {
    expect([nextBattleSpeed(1), nextBattleSpeed(2), nextBattleSpeed(3)]).toEqual([2, 3, 1]);
  });

  it('固定步在選單或掉落展示出現後立即停住', () => {
    let ticks = 0;
    runBattleSteps(3, () => ++ticks < 2);
    expect(ticks).toBe(2);
  });

  it('使用原作本機鍵跨局存讀略過展示設定，預設關閉', () => {
    const values = new Map<string, string>();
    const storage: StoragePort = {
      keys: () => [...values.keys()],
      read: (key) => values.get(key) ?? null,
      write: (key, value) => { values.set(key, value); },
      remove: (key) => { values.delete(key); },
    };
    expect(readCompactDrops(storage)).toBe(false);
    writeCompactDrops(storage, true);
    expect(values.get('ro-survivors:battle-compact-drops')).toBe('1');
    expect(readCompactDrops(storage)).toBe(true);
    writeCompactDrops(storage, false);
    expect(values.get('ro-survivors:battle-compact-drops')).toBe('0');
    expect(readCompactDrops(storage)).toBe(false);
  });
});
