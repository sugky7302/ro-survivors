import { RUNES } from '../../equipment/runes.catalog';
import { RUNE_TALENTS } from '../../talents/rune-talents';
import { jobSkillIds } from '../../skills/expedition-catalog';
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
  expect(result.stats).toMatchObject({ loose: 3, socketed: 1, gear: 1, stones: 5, presets: 2, snapshots: 1 });
  expect(result.gains).toEqual({ str: 14, luk: 2 });
  expect(result.save.data[account]).toMatchObject({
    inventory: [{ uid: 'armor15', baseProgress: { tier: 3, fp: 14 }, refine: 10, cards: [4001, null] }],
    affixShards: result.gains, dust: 50, forgeDust: 17, baseStones: { 3: 5 },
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
    sim.init({ ...setup, stash, character: { ...setup.character, talents: {} } });
    for (let i = 0; i < 180; i++) sim.step(50, { moveX: 0, moveY: 0 });
    return { events: sim.drainEvents(), summary: sim.abort() };
  });
  expect(results[0]).toEqual(results[1]);
  expect(results[0]).toEqual(results[2]);
});

it('既有配點、方案和新基底不能單獨觸發轉換', () => {
  const { first } = legacyExpedition();
  const talents = { 'swordsman.0.tempered': 1 };
  const source = sample();
  for (const inventory of [[], [{ uid: 'current', itemId: 1104, cards: [null], baseProgress: { tier: 1, fp: 6 } }]]) {
    const data = { [roster]: [{ ...first, talents }], [account]: { inventory },
      [presets]: { pilot: [{ slot: 0, at: 1, data: { v: 1, t: talents } }] } };
    expect(previewMigration({ ...source, data })).toBeUndefined();
    expect(data[roster][0]!.talents).toEqual({ 'swordsman.0.tempered': 1 });
  }
});

it('混合新舊資料僅退回不相容的配點，保留現行天賦與方案，重讀不重複補發', () => {
  const { first, setup } = legacyExpedition();
  const talents = { 'swordsman.0.tempered': 1 };
  const expedition = { core: 'bash', banished: [] };
  const current = { uid: 'current', itemId: 1104, cards: [null], baseProgress: { tier: 1, fp: 4 } };
  const source = sample();
  const data = {
    [roster]: [{ ...first, talents: { ...talents, legacy: 2 }, expedition }],
    [account]: { ...setup.stash, inventory: [...setup.stash.inventory, current] },
    [presets]: { pilot: [
      { slot: 0, at: 1, data: { v: 1, t: talents, expedition } },
      { slot: 1, at: 2, data: { v: 1, t: { 'swordsman.0.tempered': 3, legacy: 1 } } },
    ] },
  };
  const original = JSON.stringify(data);
  const result = previewMigration({ ...source, data })!;
  expect(result.stats).toMatchObject({ gear: 1, talents: 2, presets: 1, stones: 5 });
  expect(result.save.data[account]).toMatchObject({ expeditionVersion: 2, inventory: [{ uid: 'armor15' }, current] });
  expect(result.save.data[roster]).toMatchObject([{ talents, expedition }]);
  expect(result.save.data[presets]).toEqual({ pilot: [
    data[presets].pilot[0], { slot: 1, at: 2, data: { v: 1, t: talents } },
  ] });
  expect(previewMigration(result.save)).toBeUndefined();
  expect(JSON.stringify(data)).toBe(original);
});

it('十四枚舊符文各保留一個新資格，遷移後散裝和已鑲嵌數量守恆', () => {
  const ids = Object.keys(RUNES);
  expect(ids).toHaveLength(14);
  const runes = Object.fromEntries(ids.map((id, index) => [id, index + 2]));
  const source = sample({ runes });
  const before = source.data[account] as AccountStashV1;
  const after = previewMigration(source)!.save.data[account] as AccountStashV1;
  for (const id of ids) {
    const matches = RUNE_TALENTS.filter(node => node.rune === id);
    expect(matches).toHaveLength(1);
    expect(jobSkillIds(matches[0].job)).toContain(matches[0].skill);
    /** 同一個 UID 只在倉庫計數，角色與預設只是參照。 */
    const total = (stash: AccountStashV1) => (stash.runes?.[id] ?? 0) +
      (stash.inventory ?? []).flatMap(gear => gear.runes ?? []).filter(value => value === id).length;
    expect(total(after)).toBe(total(before));
  }
});
