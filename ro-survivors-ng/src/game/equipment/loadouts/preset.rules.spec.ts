import { equipGearItem } from './character-gear.rules';
import { describe, expect, it } from 'vitest';

import { initialStats } from '../../characters/character-growth.rules';
import { createCharacter } from '../../characters/character.rules';
import { applyLoadoutPreset, captureLoadoutPreset, isPresetWithinByteLimit } from './preset.rules';
import { normalizeAccountStash } from '../../inventory/account-stash';
import { getJobTalents } from '../../talents/talent.rules';

/** 建立固定角色資料，讓測試只改變本案關心的欄位。 */
function makeChar() {
  const created = createCharacter(
    {
      name: 'Aria',
      slot: 0,
      job: 'swordsman',
      look: { gender: 'f', hair: 1, hairColor: 0, cloth: 0 },
      stats: initialStats(),
    },
    { id: 'c1', createdAt: 1000, characters: [] },
  );
  return {
    ...created,
    level: 20,
    jobLevel: 10,
  };
}

describe('features/loadout-presets 方案擷取與套用純規則', () => {
  it('captureLoadoutPreset 產出 v1 快照且小於 4096 bytes', () => {
    const swRow0 = getJobTalents('swordsman').find((t) => t.row === 0 && !t.req)!;
    const char = {
      ...makeChar(),
      stats: { str: 5, agi: 2, vit: 3, int: 1, dex: 1, luk: 1 },
      talents: { [swRow0.id]: 2 },
      equipped: { armor: 'arm-1' },
      pet: 'poring',
    };
    const stash = normalizeAccountStash({
      inventory: [{ uid: 'arm-1', itemId: 2357, quality: 2, cards: [4001] }],
      cards: {},
    });

    const snap = captureLoadoutPreset(char, stash, { head_top: 2254 });
    expect(snap.v).toBe(1);
    expect(snap.j).toBe('swordsman');
    expect(snap.s).toEqual([5, 2, 3, 1, 1, 1]);
    expect(snap.e['armor']).toEqual(['arm-1', 2357]);
    expect(snap.c?.['arm-1']).toEqual([4001]);
    expect(snap.p).toBe('poring');
    expect(snap.w).toEqual({ head_top: 2254 });
    expect(isPresetWithinByteLimit(snap)).toBe(true);
  });

  it('C10 載入方案還原素質、天賦、穿戴裝備、插卡、外觀、染料與寵物', () => {
    const base = makeChar();
    const node = getJobTalents('swordsman').find((talent) => talent.row === 0 && !talent.req)!;
    const armor = { uid: 'armor', itemId: 2357, quality: 2, cards: [4001] };
    const character = { ...base, stats: { ...base.stats, str: 6 }, talents: { [node.id]: 1 },
      equipped: { armor: armor.uid }, look: { ...base.look, cloth: 2 }, pet: 'poring' };
    const preset = captureLoadoutPreset(character, normalizeAccountStash({ inventory: [armor] }), { head_top: 5367 });
    const stash = normalizeAccountStash({ inventory: [{ ...armor, cards: [null] }], cards: { 4001: 1 } });
    const result = applyLoadoutPreset(base, stash, preset, { ownedPets: new Set(['poring']), isValidClothDye: (row) => row === 2 });
    expect(result.character).toMatchObject(character);
    expect(result.stash.inventory[0].cards).toEqual([4001]);
    expect(result.stash.cards).toEqual({});
    expect(result.wornCosmetics).toEqual({ head_top: 5367 });
    expect(result.warnings).toEqual([]);
  });

  it('C10 載入時從本次卸下的裝備借卡並搬移至目標裝備', () => {
    const baseChar = makeChar();
    const stashA = normalizeAccountStash({
      inventory: [
        { uid: 'arm-1', itemId: 2357, quality: 2, cards: [4001] },
        { uid: 'arm-2', itemId: 2357, quality: 2, cards: [null] },
      ],
      cards: {},
    });
    const presetA = captureLoadoutPreset({ ...baseChar, equipped: { armor: 'arm-1' } }, stashA);

    // 玩家把 4001 卡片移去穿戴 arm-2，現在庫存沒有 4001
    const charNow = { ...baseChar, equipped: { armor: 'arm-2' } };
    const stashNow = normalizeAccountStash({
      inventory: [
        { uid: 'arm-1', itemId: 2357, quality: 2, cards: [null] },
        { uid: 'arm-2', itemId: 2357, quality: 2, cards: [4001] },
      ],
      cards: {},
    });

    const applied = applyLoadoutPreset(charNow, stashNow, presetA);
    expect(applied.warnings).toEqual([]);
    expect(applied.character.equipped['armor']).toBe('arm-1');
    const arm1 = applied.stash.inventory.find((g) => g.uid === 'arm-1')!;
    const arm2 = applied.stash.inventory.find((g) => g.uid === 'arm-2')!;
    expect(arm1.cards).toEqual([4001]);
    expect(arm2.cards).toEqual([null]);
  });

  it('裝備已售出、寵物遺失與卡片短缺時保留現狀並回報對應警告鍵', () => {
    const baseChar = makeChar();
    const stash = normalizeAccountStash({
      inventory: [{ uid: 'arm-1', itemId: 2357, quality: 2, cards: [null] }],
      cards: {},
    });
    const preset = {
      v: 1 as const,
      j: 'swordsman',
      s: [1, 1, 1, 1, 1, 1] as const,
      t: {},
      e: {
        armor: ['arm-1', 2357] as const,
        weapon: ['gone-wep', 1104] as const,
      },
      c: { 'arm-1': [4001] },
      d: 0,
      p: 'poring',
    };

    const applied = applyLoadoutPreset(baseChar, stash, preset, {
      ownedPets: new Set<string>(),
    });

    const keys = applied.warnings.map((w) => w.key);
    expect(keys).toContain('npc.kafra.warning.missingItem');
    expect(keys).toContain('npc.kafra.warning.missingCard');
    expect(keys).toContain('npc.kafra.warning.missingPet');
  });
});

it('配裝與手動換裝共用雙持資格，不讓副手覆蓋主手或穿戴其他角色的裝備', () => {
  const assassin = { ...makeChar(), job: 'assassin' as const, promotion: 'assassin' as const };
  const stash = normalizeAccountStash({ inventory: [
    { uid: 'main', itemId: 1207, cards: [] }, { uid: 'dagger', itemId: 1219, cards: [4115] },
    { uid: 'sword', itemId: 1105, cards: [] }, { uid: 'katar', itemId: 1252, cards: [] },
    { uid: 'bound', owner: 'other', itemId: 1219, cards: [] },
  ] });
  const primary = equipGearItem(assassin, stash, 'main', 'weapon').character;
  for (const uid of ['dagger', 'sword']) {
    const dual = equipGearItem(primary, stash, uid, 'shield');
    expect(dual.character.equipped).toEqual({ weapon: 'main', shield: uid });
    const preset = captureLoadoutPreset(dual.character, stash);
    expect(applyLoadoutPreset(assassin, stash, preset).character.equipped).toEqual(dual.character.equipped);
    expect(applyLoadoutPreset(makeChar(), stash, preset).character.equipped['shield']).toBeUndefined();
    expect(equipGearItem(dual.character, stash, 'katar', 'weapon').character.equipped).toEqual({ weapon: 'katar' });
  }
  expect(equipGearItem(assassin, stash, 'katar', 'shield').ok).toBe(false);
  expect(equipGearItem(makeChar(), stash, 'sword', 'shield').ok).toBe(false);
  expect(equipGearItem(assassin, stash, 'sword', 'shield', [
    { id: 'other', name: 'Other', equipped: { weapon: 'sword' } },
  ]).ok).toBe(false);
  const bad = { ...captureLoadoutPreset(primary, stash), e: { shield: ['bound', 1219] as const } };
  expect(applyLoadoutPreset(assassin, stash, bad).character.equipped).toEqual({});
});

it('角色與預設獨立，未解鎖套用不啟用放逐，舊預設清空兩欄', () => {
  const stash = normalizeAccountStash();
  const mage = { ...makeChar(), job: 'mage' as const };
  const hero = { ...mage, expedition: { core: 'coldbolt', banished: ['firebolt'] } };
  const preset = captureLoadoutPreset(hero, stash);
  expect(preset.expedition).not.toBe(hero.expedition);
  expect(applyLoadoutPreset(mage, stash, preset).character.expedition).toEqual({ core: 'coldbolt', banished: [] });
  expect(applyLoadoutPreset(mage, stash, preset, { banishUnlocked: true }).character.expedition).toEqual(hero.expedition);
  expect(applyLoadoutPreset(hero, stash, captureLoadoutPreset(mage, stash)).character.expedition)
    .toEqual({ core: null, banished: [] });
});
