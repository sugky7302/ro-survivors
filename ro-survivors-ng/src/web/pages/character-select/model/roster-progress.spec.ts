import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ACCOUNT_STASH_STORAGE_KEY, normalizeAccountStash, COSMETICS_STORAGE_KEY } from '@game/inventory';
import { CHARACTER_STORAGE_KEY, createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@game/characters';
import { runSnapshotKey } from '@game';
import { LocalPresetRepository } from '@web/adapters/loadout-presets';
import { captureLoadoutPreset } from '@game/equipment';
import { LOCAL_STORAGE_PORT, type StoragePort } from '@web/adapters/storage';
import { assignStarterGear, deleteRosterCharacter, readStash } from './roster-progress';

function character(id: string, slot: number) {
  return createCharacter(
    { job: 'swordsman', look: DEFAULT_CHARACTER_LOOK, name: id, slot, stats: initialStats() },
    { characters: [], id, createdAt: 3 },
  );
}

describe('選角進度組合', () => {
  it('C10 刪除角色時同步清除其方案，保留其他角色的方案', () => {
    const first = character('char-1', 0);
    const second = character('char-2', 1);
    const values = new Map([[CHARACTER_STORAGE_KEY, JSON.stringify([first, second])]]);
    const storage: StoragePort = {
      keys: () => [...values.keys()], read: (key) => values.get(key) ?? null,
      write: (key, value) => { values.set(key, value); }, remove: (key) => { values.delete(key); },
    };
    TestBed.configureTestingModule({ providers: [{ provide: LOCAL_STORAGE_PORT, useValue: storage }] });
    const presets = TestBed.inject(LocalPresetRepository);
    const stash = normalizeAccountStash();
    presets.saveSlot(first.id, 0, captureLoadoutPreset(first, stash));
    presets.saveSlot(second.id, 2, captureLoadoutPreset(second, stash));
    deleteRosterCharacter(storage, [first, second], stash, first.id, (id) => presets.deleteByCharacterId(id));
    expect(presets.listForCharacter(first.id)).toEqual([null, null, null, null, null]);
    expect(presets.listForCharacter(second.id)[2]).toBeTruthy();
  });
  it('發放一次專屬裝備並建立裝備欄引用', () => {
    let index = 0;
    const created = assignStarterGear(
      character('char-1', 0),
      normalizeAccountStash(),
      () => `gear-${++index}`,
    );
    expect(created.stash.inventory.map(({ itemId }) => itemId)).toEqual([1101, 2101, 2301]);
    expect(created.stash.inventory.every(({ owner }) => owner === 'char-1')).toBe(true);
    for (const gear of created.stash.inventory) {
      expect(gear).toMatchObject({ tier: 1, baseProgress: { tier: 1, fp: 6 }, cards: [null] });
    }
    expect(created.character.equipped).toEqual({
      weapon: 'gear-1',
      shield: 'gear-2',
      armor: 'gear-3',
    });
    expect(assignStarterGear(created.character, created.stash, () => 'unused')).toEqual(created);
  });

  it('刪除角色專屬資料，保留共享裝備、收藏和其他角色', () => {
    const first = character('char-1', 0);
    const second = character('char-2', 5);
    const run = runSnapshotKey(first.id);
    const history = `ro-survivors.stages-seen.v1.${first.id}`;
    const values = new Map<string, string>([
      [CHARACTER_STORAGE_KEY, JSON.stringify([first, second])],
      [
        ACCOUNT_STASH_STORAGE_KEY,
        JSON.stringify(
          normalizeAccountStash({
            inventory: [
              { uid: 'starter', itemId: 1101, cards: [], owner: first.id },
              { uid: 'shared', itemId: 2270, cards: [] },
            ],
          }),
        ),
      ],
      [run, '{}'],
      [history, '["prontera"]'],
      [
        COSMETICS_STORAGE_KEY,
        '{"owned":[5367],"worn":{"char-1":{"head_top":5367},"char-2":{"head_top":5367}}}',
      ],
    ]);
    const storage: StoragePort = {
      keys: () => [...values.keys()],
      read: (key) => values.get(key) ?? null,
      write: (key, value) => {
        values.set(key, value);
      },
      remove: (key) => {
        values.delete(key);
      },
    };
    deleteRosterCharacter(storage, [first, second], readStash(storage, [first, second]), first.id);
    expect(JSON.parse(values.get(CHARACTER_STORAGE_KEY) ?? '')).toEqual([second]);
    expect(readStash(storage, [second]).inventory.map(({ uid }) => uid)).toEqual(['shared']);
    expect(values.has(run)).toBe(false);
    expect(values.has(history)).toBe(false);
    expect(JSON.parse(values.get(COSMETICS_STORAGE_KEY) ?? '')).toEqual({
      owned: [5367],
      worn: { 'char-2': { head_top: 5367 } },
    });
  });
});
