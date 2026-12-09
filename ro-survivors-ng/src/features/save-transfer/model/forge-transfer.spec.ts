import { describe, expect, it } from 'vitest';
import { ACCOUNT_STASH_STORAGE_KEY } from '@entities/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@entities/character';
import { activeRuneWord, readForgeState } from '@entities/item';
import { JobId } from '@entities/job';
import { SAVE_CHARACTERS_KEY } from '@entities/save-game';
import type { StoragePort } from '@shared/lib/storage';
import { createFullTransferSave, previewTransferSave, readTransferSave, transferBackup } from './transfer-save';

const rolls = ['str','agi','int','dex','luk'].map((stat) => ({ stat, tierRoll: 0.5, valueRoll: 0.5 }));
const gear = {
  uid: 'shield-1', itemId: 2104, quality: 6, refine: 15, tier: 3,
  cards: [4001, null, 4002], jewels: ['red-1', 'blue-1'], runes: ['poringGel'],
  affixes: [{stat: 'str', value: 8}, {stat: 'dex', value: 7}, {stat: 'armor', value: 2.8}],
  forge: { version: 1, startQuality: 0, failures: 0, rolls, locks: [1], rerollsUsed: 3 },
};
const now = new Date('2026-12-08T06:00:00Z');

/** 建立可注入局部寫入錯誤的本機儲存替身。 */
function memory(account: unknown = { inventory: [gear] }, characters: readonly unknown[] = []): StoragePort {
  const values = new Map([[SAVE_CHARACTERS_KEY, JSON.stringify(characters)], [ACCOUNT_STASH_STORAGE_KEY, JSON.stringify(account)]]);
  return {
    keys: () => [...values.keys()],
    read: (key) => values.get(key) ?? null,
    write: (key, value) => { values.set(key, value); },
    remove: (key) => { values.delete(key); },
  };
}

describe('裝備存檔投影與完整備份', () => {
  it('相容投影限制品質、精煉、詞條及裝備孔位，在匯出副本回填鑲嵌物', () => {
    const storage = memory({ inventory: [gear], runeFragments: 4, runes: { poringGel: 1 }, runeCatalog: ['poringGel'], runeRewardedRuns: ['settled'] });
    const raw = storage.read(ACCOUNT_STASH_STORAGE_KEY);
    const { save, differences } = previewTransferSave(storage, now);
    const account = save.data[ACCOUNT_STASH_STORAGE_KEY];
    expect(account).toMatchObject({
      inventory: [{ uid: gear.uid, quality: 4, refine: 10, cards: [4001, null], jewels: ['red-1'],
        affixes: [{stat: 'str', value: 3}, {stat: 'dex', value: 3}, {stat: 'armor', value: 1.2}] }],
      cards: { 4002: 1 }, jewels: { 'blue-1': 1 },
    });
    expect(JSON.stringify(account)).not.toMatch(/"forge"|"runes"|"runeFragments"|"runeCatalog"|"runeRewardedRuns"/);
    expect(differences).toMatchObject([{ uid: gear.uid, fromQuality: 6, toQuality: 4, fromRefine: 15, toRefine: 10 }]);
    expect(readTransferSave(JSON.stringify(save))).toEqual(JSON.parse(JSON.stringify(save)));
    expect(storage.read(ACCOUNT_STASH_STORAGE_KEY)).toBe(raw);
  });

  it('單機備份保留已支付候選和 +15，匯入寫入失敗時還原', () => {
    const pending = {
      ...gear,
      forge: {
        ...gear.forge, rolls: rolls.slice(0, 4),
        pending: { level: 15, choices: ['shield_bash','holy_cross','grand_cross'].map((skill) => ({
          stat: 'skill', skill, tierRoll: 0.2, valueRoll: 0.5,
        })) },
      },
    };
    expect(readForgeState(pending)?.pending).toBeDefined();
    const savedAccount = { inventory: [pending], runeFragments: 4, runes: { poringGel: 1 }, runeCatalog: ['poringGel'], runeRewardedRuns: ['settled'] };
    const source = memory(savedAccount);
    expect(() => previewTransferSave(source, now)).toThrow();
    const full = createFullTransferSave(source, now);
    expect(full.version).toBe(2);
    const restored = readTransferSave(JSON.stringify(full));
    expect(restored).toEqual(full);
    const target = memory({ inventory: [] });
    const previous = target.read(ACCOUNT_STASH_STORAGE_KEY);
    const write = target.write;
    target.write = (key, value) => {
      if (key === ACCOUNT_STASH_STORAGE_KEY && value !== previous) throw new Error('空間不足');
      write(key, value);
    };
    expect(() => transferBackup(target, restored, now, () => undefined)).toThrow();
    expect(target.read(ACCOUNT_STASH_STORAGE_KEY)).toBe(previous);
    target.write = write;
    transferBackup(target, restored, now, () => undefined);
    expect(JSON.parse(target.read(ACCOUNT_STASH_STORAGE_KEY)!)).toEqual(savedAccount);
  });

  it('沒有新制裝備時，匯入前的自動備份仍能還原整個符文庫存', () => {
    const stock = { inventory: [], runeFragments: 12, runes: { poringGel: 1 }, runeCatalog: ['poringGel'], runeRewardedRuns: ['first-run'] };
    const storage = memory(stock);
    const replacement = createFullTransferSave(memory({ inventory: [] }), now);
    let backup = '';
    transferBackup(storage, replacement, now, (save) => { backup = JSON.stringify(save); });

    const recovered = readTransferSave(backup);
    expect(recovered.version).toBe(2);
    transferBackup(storage, recovered, now, () => undefined);
    expect(JSON.parse(storage.read(ACCOUNT_STASH_STORAGE_KEY)!)).toEqual(stock);
  });

  it('完整備份還原穿戴和指定符文之語，相容 v1 往返保留可表示的部分', () => {
    const equipped = { shield: gear.uid };
    const selection = { uid: gear.uid };
    const character = {
      ...createCharacter(
        { name: '裝備備份', slot: 0, job: JobId.Swordsman, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
        { id: 'forge-save', createdAt: 1, characters: [] },
      ),
      equipped, runeWordChoice: selection, forgeStageEligibility: ['sunken'],
    };
    const shield = { ...gear, runes: ['poringGel', 'thiefBugShell', null] };
    const account = { inventory: [shield], runeFragments: 9, runes: { poringGel: 2 }, runeCatalog: ['poringGel', 'thiefBugShell'], runeRewardedRuns: ['settled'] };
    const storage = memory(account, [character]);
    const target = memory({ inventory: [] });
    const full = readTransferSave(JSON.stringify(createFullTransferSave(storage, now)));
    transferBackup(target, full, now, () => undefined);
    const savedAccount = JSON.parse(target.read(ACCOUNT_STASH_STORAGE_KEY)!);
    const [savedCharacter] = JSON.parse(target.read(SAVE_CHARACTERS_KEY)!);
    expect(savedAccount).toEqual(account);
    expect(savedCharacter.runeWordChoice).toEqual(selection);
    expect(savedCharacter.forgeStageEligibility).toEqual(['sunken']);
    expect(activeRuneWord(savedCharacter.equipped, savedAccount.inventory, selection)?.word.id).toBe('dawnGuard');

    const legacy = readTransferSave(JSON.stringify(previewTransferSave(storage, now).save));
    transferBackup(target, legacy, now, () => undefined);
    const legacyAccount = JSON.parse(target.read(ACCOUNT_STASH_STORAGE_KEY)!);
    const [legacyCharacter] = JSON.parse(target.read(SAVE_CHARACTERS_KEY)!);
    expect(legacyCharacter.equipped).toEqual(equipped);
    expect(legacyCharacter.runeWordChoice).toBeUndefined();
    expect(legacyAccount.inventory[0]).toMatchObject({ uid: shield.uid, refine: 10, quality: 4 });
    expect(legacyAccount.inventory[0].runes).toBeUndefined();
    expect(legacyAccount.runeFragments).toBeUndefined();
  });
});
