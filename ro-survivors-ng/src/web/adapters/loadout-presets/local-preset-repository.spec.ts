import { TestBed } from '@angular/core/testing';
import { expect, it } from 'vitest';
import { PRESETS_STORAGE_KEY, type LoadoutPresetData, type PresetSlotIndex } from '@game/equipment';
import { LOCAL_STORAGE_PORT, type StoragePort } from '@web/adapters/storage';
import { LocalPresetRepository } from './index';

const data: LoadoutPresetData = {
  v: 1, j: 'knight', s: [1, 1, 1, 1, 1, 1], t: { 'advanced_spiral.mastery': 1 }, sp: 0, sp2: 1,
  e: { weapon: ['sword', 1105] }, c: { sword: [4115] }, d: 1, p: '',
};

/** 每次建立隔離儲存空間，直接比對寫回前後的 v1 字串。 */
function setup(raw: string) {
  const values = new Map([[PRESETS_STORAGE_KEY, raw]]);
  const storage: StoragePort = {
    read: key => values.get(key) ?? null,
    write: (key, value) => { values.set(key, value); },
    keys: () => [...values.keys()],
    remove: key => { values.delete(key); },
  };
  TestBed.configureTestingModule({ providers: [{ provide: LOCAL_STORAGE_PORT, useValue: storage }] });
  return { repo: TestBed.inject(LocalPresetRepository), stored: () => storage.read(PRESETS_STORAGE_KEY) };
}

it('三格舊檔與省略空格的清單按 slot 還原，新增第四與第五格不改動其他角色', () => {
  const first = { slot: 0, at: 1, data, name: '原配裝' };
  const third = { ...first, slot: 2, name: '第三組' };
  const raw = JSON.stringify({ a: [first, null, third], b: [third] });
  const { repo, stored } = setup(raw);
  expect(repo.listForCharacter('a')).toEqual([first, null, third, null, null]);
  expect(repo.listForCharacter('b')).toEqual([null, null, third, null, null]);
  expect(stored()).toBe(raw);
  repo.saveSlot('a', 3, data);
  repo.saveSlot('a', 4, data);
  repo.renameSlot('a', 4, '  首領  ');
  repo.saveSlot('a', 4, { ...data, d: 2 });
  const slots = repo.listForCharacter('a');
  expect(slots.slice(0, 3)).toEqual([first, null, third]);
  expect(slots[4]).toMatchObject({ name: '首領', data: { ...data, d: 2 } });
  expect(repo.clearSlot('a', 4)[3]?.data).toEqual(data);
  expect(JSON.parse(stored()!).b).toEqual([third]);
  repo.deleteByCharacterId('a');
  expect(repo.listForCharacter('b')[2]).toEqual(third);
  expect(repo.listForCharacter('a')).toEqual(Array(5).fill(null));
});

it('越界、非整數、空格改名與過大方案均不寫回', () => {
  const { repo, stored } = setup('{}');
  for (const id of [-1, 1.5, 5, '4']) {
    const index = id as PresetSlotIndex;
    expect(() => repo.saveSlot('a', index, data)).toThrow(RangeError);
    expect(() => repo.renameSlot('a', index, '名稱')).toThrow(RangeError);
    expect(() => repo.clearSlot('a', index)).toThrow(RangeError);
  }
  expect(() => repo.renameSlot('a', 4, '名稱')).toThrow();
  expect(repo.saveSlot('a', 4, { ...data, p: 'x'.repeat(5000) }).ok).toBe(false);
  expect(() => repo.saveSlot('a', 4, { ...data, sp2: 3 })).toThrow(TypeError);
  expect(stored()).toBe('{}');
});

it('損毀槽位不影響同角色其餘有效方案', () => {
  const good = { slot: 3, at: 10, data };
  const { repo } = setup(JSON.stringify({ a: [
    { ...good, slot: 0, data: { ...data, e: { weapon: false } } },
    { ...good, slot: 1, data: { ...data, t: null } },
    { ...good, slot: 2, data: { ...data, sp2: 3 } },
    { ...good, slot: 4, data: { ...data, w: { head: 'hat' } } },
    good, { ...good, slot: 5 },
  ] }));
  expect(repo.listForCharacter('a')).toEqual([null, null, null, { ...good, name: null }, null]);
});

it.each(['{', 'null', '[]'])('整份存檔不可讀時不以空白檔覆寫 %s', raw => {
  const { repo, stored } = setup(raw);
  expect(() => repo.saveSlot('a', 4, data)).toThrow();
  expect(() => repo.deleteByCharacterId('a')).toThrow();
  expect(stored()).toBe(raw);
});
