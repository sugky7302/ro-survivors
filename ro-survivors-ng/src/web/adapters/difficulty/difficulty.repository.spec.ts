import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { DIFFICULTY_STORAGE_KEY, huntLevel } from '@game/stages';
import { LOCAL_STORAGE_PORT, type StoragePort } from '@web/adapters/storage';
import { DifficultyRepository } from './difficulty.repository';

/** 使用與玩家資料隔離的儲存空間，供測試檢查偏好是否寫回。 */
function createMemoryStorage(): StoragePort {
  const map = new Map<string, string>();
  return {
    keys: () => [...map.keys()],
    read: (k) => map.get(k) ?? null,
    write: (k, v) => {
      map.set(k, v);
    },
    remove: (k) => {
      map.delete(k);
    },
  };
}

describe('DifficultyRepository', () => {
  it('舊地獄偏好套用最高難度，簡單與自訂回到普通，載入時不寫回', () => {
    const storage = createMemoryStorage();
    TestBed.configureTestingModule({ providers: [{ provide: LOCAL_STORAGE_PORT, useValue: storage }] });
    const repo = TestBed.inject(DifficultyRepository);
    const preferences = { bank: 1, pace: 3, pick: 2, autoSalvage: 1 };
    const hell2 = { count: 2.2, damage: 1.3, hp: 1.6, speed: 1.3, events: 1.6 };
    const saved = JSON.stringify({ ...hell2, ...preferences, revenge: 1 });
    storage.write(DIFFICULTY_STORAGE_KEY, saved);
    expect(repo.loadTrial()).toMatchObject(hell2);
    expect(repo.load()).toMatchObject({ ...preferences, count: 3.5, revenge: 1 });
    expect(huntLevel(repo.load())).toBe('hell6');
    expect(storage.read(DIFFICULTY_STORAGE_KEY)).toBe(saved);
    for (const legacy of [{ speed: 1.13 }, { easy: 1, events: 2, count: 2.5 }]) {
      storage.write(DIFFICULTY_STORAGE_KEY, JSON.stringify({ ...preferences, ...legacy, revenge: 1 }));
      expect(repo.load()).toMatchObject({ ...preferences, easy: 0, revenge: 0 });
      expect(huntLevel(repo.load())).toBe('normal');
    }
  });

  it('儲存並讀回經正規化的難度偏好至 ro-survivors.difficulty.v1', () => {
    const storage = createMemoryStorage();
    TestBed.configureTestingModule({
      providers: [{ provide: LOCAL_STORAGE_PORT, useValue: storage }],
    });
    const repo = TestBed.inject(DifficultyRepository);

    const saved = repo.save({
      count: 99,
      damage: 1.75,
      hp: 2.5,
      speed: 1.75,
      events: 2.5,
      pace: 2,
      bank: 1,
      easy: 0,
      bossUp: 1,
    });
    expect(saved.count).toBe(3.5);
    expect(saved.pace).toBe(2);
    expect(storage.read(DIFFICULTY_STORAGE_KEY)).toBeTruthy();

    const loaded = repo.load(true);
    expect(loaded.count).toBe(3.5);
    expect(loaded.bossUp).toBe(1);

    const reset = repo.reset();
    expect(reset.count).toBe(1);
    expect(reset.pace).toBe(1);
  });
});
