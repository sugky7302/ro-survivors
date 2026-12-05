import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '@entities/account-stash';
import { createCharacter, initialStats } from '@entities/character';
import { getJobTalents } from '@entities/talent';
import {
  applyLoadoutPreset,
  captureLoadoutPreset,
  isPresetWithinByteLimit,
} from '../index';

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

  it('applyLoadoutPreset 可從卸下的舊裝備自動借卡搬移至目標裝備', () => {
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
    expect(keys).toContain('Ya no tienes {item}.');
    expect(keys).toContain('Te falta {card}.');
    expect(keys).toContain('Ya no tienes a {pet}.');
  });
});
