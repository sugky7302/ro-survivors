import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { DIFFICULTY_STORAGE_KEY } from '@game/stages';
import { LOCAL_STORAGE_PORT, type StoragePort } from '@web/adapters/storage';
import { DifficultyRepository } from './difficulty.repository';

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
