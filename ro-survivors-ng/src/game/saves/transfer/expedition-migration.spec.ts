import { expect, it } from 'vitest';
import { ACCOUNT_STASH_STORAGE_KEY as account, normalizeAccountStash, type AccountStashV1 } from '../../inventory/account-stash';
import { PRESETS_STORAGE_KEY as presets } from '../../equipment/loadouts/preset.types';
import { DefaultBattleSimulator } from '../../runtime/battle-simulator';
import { legacyExpedition } from '../../testing/legacy-expedition';
import { SAVE_CHARACTERS_KEY as roster } from '../save-v1';
import type { StandaloneSave } from '../save-standalone';
import { previewMigration } from './expedition-migration';
import { createFullTransferSave, prepareTransfer, previewTransferSave, readTransferSave } from './transfer-save';

/** 兩組配裝引用同一件 +15 裝備，快照也有相同裝備的副本。 */
function sample(patch: AccountStashV1 = {}): StandaloneSave {
  const { first, second, advanced, setup, snapshot } = legacyExpedition();
  const data = { v: 1, j: 'knight', s: [1, 1, 1, 1, 1, 1], t: { a: 2 }, e: { armor: ['armor15', 2357] }, d: 0, p: '' };
  return { version: 2, format: 'ro-survivors-standalone', exportedAt: new Date(0).toISOString(), data: {
    [roster]: [first, second, advanced], [account]: { ...setup.stash, ...patch },
    [presets]: { knight2: [{ slot: 0, at: 1, data }, { slot: 1, at: 2, data }] },
    'ro-survivors.run.v1.knight2': snapshot,
  } };
}

it('T01 預覽不寫入，預設與快照不重複計數，完整備份及相容匯出各自保留合法欄位', () => {
  const source = sample();
  const original = JSON.stringify(source);
  const result = previewMigration(source)!;
  expect(JSON.stringify(source)).toBe(original);
  expect(result.stats).toMatchObject({ loose: 3, socketed: 1, gear: 1, stones: 5, runes: 1, presets: 2, snapshots: 1 });
  expect(result.gains).toEqual({ str: 14, luk: 2 });
  expect(result.save.data[account]).toMatchObject({
    inventory: [{ uid: 'armor15', baseProgress: { tier: 3, fp: 14 }, refine: 10, cards: [4001, null], runes: ['poringGel'] }],
    runes: { thiefBugShell: 1 }, affixShards: result.gains, dust: 50, forgeDust: 17, baseStones: { 3: 5 },
  });
  expect(result.save.data['ro-survivors.run.v1.knight2']).toEqual(source.data['ro-survivors.run.v1.knight2']);
  expect(previewMigration(result.save)).toBeUndefined();
  const now = new Date(0);
  const { replacement } = prepareTransfer(new Map(), result.save, now);
  const full = createFullTransferSave(replacement, now);
  expect(readTransferSave(JSON.stringify(full))).toEqual(JSON.parse(JSON.stringify(result.save)));
  expect(prepareTransfer(replacement, full, now).replacement).toEqual(replacement);
  const legacy = previewTransferSave(replacement, now);
  expect(legacy.differences.some(e => e.uid === 'armor15')).toBe(true);
  expect(legacy.save.data[presets]).toBeUndefined();
  expect(legacy.save.data[account]).not.toHaveProperty('affixShards');
  expect(JSON.stringify(legacy.save.data[account])).not.toContain('baseProgress');
});

it('未知對照、重複 UID 和入帳溢位都拒絕整批轉換', () => {
  const item = legacyExpedition().setup.stash.inventory[0]!;
  for (const patch of [{ jewels: { 'g.unknown.2': 1 } }, { inventory: [item, item] },
    { affixShards: { str: Number.MAX_SAFE_INTEGER } }]) {
    const source = sample(patch);
    const before = JSON.stringify(source);
    expect(() => previewMigration(source)).toThrow();
    expect(JSON.stringify(source)).toBe(before);
  }
});

it('五色對照、精煉升階和超額卡片退庫不遺失數量', () => {
  const result = previewMigration(sample({ jewels: {
    'r.bash.0': 1, 'y.bash.reach.1': 1, 'o.crit.2': 1, 'o.area.3': 1,
    'b.hp.4': 1, 'b.regen.2': 1, 'b.dr.3': 1,
  }, inventory: [{ uid: 'armor15', itemId: 2357, tier: 1, refine: 8, cards: [4001, 4002] }] }))!;
  expect(result.gains).toEqual({ str: 1, dex: 2, critDmg: 3, cd: 4, vit: 8, damageReduction: 4, luk: 2 });
  expect(result.save.data[account]).toMatchObject({ cards: { 4002: 1 }, inventory: [{ baseProgress: { tier: 2 } }] });
});

it('轉換及完整備份重讀後，相同配置的固定種子戰鬥一致', () => {
  const { setup } = legacyExpedition();
  const save = previewMigration(sample())!.save;
  const fresh = normalizeAccountStash({ inventory: [{
    uid: 'armor15', itemId: 2357, tier: 3, quality: 3, refine: 10, cards: [4001, null], runes: ['poringGel'],
    baseProgress: { tier: 3, fp: 14, branch: 'defense' },
  }] });
  const results = [save, readTransferSave(JSON.stringify(save)), { data: { [account]: fresh } }].map(archive => {
    const sim = new DefaultBattleSimulator();
    const stash = normalizeAccountStash(archive.data[account] as AccountStashV1);
    sim.init({ ...setup, stash, character: { ...setup.character, talents: {}, runeWordChoice: { uid: null } } });
    for (let i = 0; i < 180; i++) sim.step(50, { moveX: 0, moveY: 0 });
    return { events: sim.drainEvents(), summary: sim.abort() };
  });
  expect(results[0]).toEqual(results[1]);
  expect(results[0]).toEqual(results[2]);
});
