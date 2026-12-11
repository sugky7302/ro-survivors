import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '@entities/account-stash';
import { createCharacter, initialStats } from '@entities/character';
import { computeRefinedBaseStats, ForgeQuality, getGearStatEffects, readForgeState } from '@entities/item';
import { craftForgeOre, settleForgeAffix } from './blacksmith.rules';
import {
  getBlacksmithRefinePreview,
  isRefinableGear,
  performLocalRefine,
} from '../index';

/** 建立可在測試庫存穿戴武器與盾牌的角色。 */
function makeChar() {
  return createCharacter(
    {
      name: 'Smithy',
      slot: 0,
      job: 'swordsman',
      look: { gender: 'm', hair: 1, hairColor: 0, cloth: 0 },
      stats: initialStats(),
    },
    { id: 'c1', createdAt: 1000, characters: [] },
  );
}

describe('widgets/blacksmith 精煉純規則', () => {
  it('排除不可精煉的部位，報價只判斷卡普拉點數', () => {
    const gear = { uid: 'w', itemId: 1104, refine: 4, cards: [] };
    expect(isRefinableGear({ uid: 's', itemId: 1101, cards: [] }, 'c1')).toBe(false);
    expect(isRefinableGear({ uid: 'a', itemId: 2629, cards: [] }, 'c1')).toBe(false);
    expect(isRefinableGear(gear, 'c1')).toBe(true);
    const stash = normalizeAccountStash({ kafra: 13 });
    expect(getBlacksmithRefinePreview(gear, stash)).toMatchObject({
      maxLevel: 15, nextLevel: 5, successRate: 90, kafra: 14, canRefine: false,
    });
    expect(getBlacksmithRefinePreview(gear, { ...stash, kafra: 14 })?.canRefine).toBe(true);
  });

  it('一般裝備沿用方案 C。失敗保留穿戴與插卡，成功只提升基礎攻擊', () => {
    const char = { ...makeChar(), equipped: { weapon: 'w1' } };
    const gear = { uid: 'w1', itemId: 1104, refine: 4, quality: 2, cards: [4001], affixes: [{ stat: 'str', value: 10 }] };
    let stash = normalizeAccountStash({ inventory: [gear], materials: { 1011: 2 }, kafra: 5000 });
    const effects = getGearStatEffects(gear);
    const failed = performLocalRefine(char, stash, gear.uid, [], () => 0.99);
    expect(failed).toMatchObject({ attempted: true, success: false, destroyed: false, character: char });
    expect(failed.stash.inventory[0]).toMatchObject({ ...gear, refinement: { version: 1, legacyAffixLevel: 4, failures: 1 } });
    expect(getGearStatEffects(failed.stash.inventory[0]!)).toEqual(effects);
    expect(getBlacksmithRefinePreview(failed.stash.inventory[0]!, failed.stash)?.successRate).toBe(100);
    stash = failed.stash;

    for (let level = 5; level <= 15; level++) {
      const result = performLocalRefine(char, stash, gear.uid, [], () => 0);
      const upgraded = result.stash.inventory[0]!;
      expect(result).toMatchObject({ attempted: true, success: true, newRefine: level });
      expect(upgraded).toMatchObject({ ...gear, refine: level });
      expect(getGearStatEffects(upgraded)).toEqual(effects);
      expect(computeRefinedBaseStats(upgraded).atk).toBeGreaterThanOrEqual(computeRefinedBaseStats(stash.inventory[0]!).atk);
      expect(result.stash.materials).toEqual({ 1011: 2 });
      stash = result.stash;
    }
    expect(performLocalRefine(char, stash, gear.uid, [], () => 0).stash).toBe(stash);
  });
});

describe('方案 C 鐵匠結算', () => {
  it('遺物 +15 的第八次嘗試必定成功，並保留原有詞綴與鑲嵌', () => {
    const gear = {
      uid: 'shield', itemId: 2104, refine: 14, quality: ForgeQuality.Artifact,
      cards: [4001], jewels: ['red:1'],
      forge: {
        version: 1, startQuality: ForgeQuality.Common, failures: 0,
        rolls: ['str', 'agi', 'int', 'dex'].map((stat) => ({ stat, tierRoll: 0.9, valueRoll: 0.4 })),
      },
    };
    const char = { ...makeChar(), equipped: { shield: gear.uid } };
    let stash = normalizeAccountStash({ inventory: [gear], materials: { 7619: 40 }, kafra: 5000 });
    const poor = { ...stash, kafra: 499 };
    expect(performLocalRefine(char, poor, gear.uid, [], () => 0).stash).toBe(poor);
    for (let attempt = 0; attempt < 7; attempt++) {
      expect(getBlacksmithRefinePreview(stash.inventory[0]!, stash)?.successRate).toBe(30 + attempt * 10);
      const result = performLocalRefine(char, stash, gear.uid, [], () => 0.99);
      expect(result).toMatchObject({ attempted: true, success: false, destroyed: false, character: char });
      expect(result.stash.inventory[0]).toMatchObject({ refine: 14, cards: gear.cards, jewels: gear.jewels });
      expect(readForgeState(result.stash.inventory[0]!)?.failures).toBe(attempt + 1);
      expect(result.stash.materials[7619]).toBe(40);
      expect(result.stash.kafra).toBe(5000 - (attempt + 1) * 500);
      stash = result.stash;
    }
    const promoted = performLocalRefine(char, stash, gear.uid, [], () => 0.99);
    expect(promoted).toMatchObject({ success: true, newRefine: 15 });
    const reopened = normalizeAccountStash(JSON.parse(JSON.stringify(promoted.stash)));
    const preview = getBlacksmithRefinePreview(reopened.inventory[0]!, reopened)!;
    expect(preview.forge?.state).toMatchObject({ failures: 0, rolls: gear.forge.rolls });
    expect(preview.forge?.state.pending).toBeUndefined();
    expect(reopened.inventory[0]).toMatchObject({ cards: gear.cards, jewels: gear.jewels, quality: ForgeQuality.Artifact });
    expect(reopened.kafra).toBe(1000);
    expect(reopened.materials).toEqual({ 7619: 40 });
    expect(settleForgeAffix(reopened, gear.uid, 15, 1)).toBeUndefined();
  });

  it('以三枚同種一般礦與 50 卡普拉點數 合成濃縮礦', () => {
    const stash = normalizeAccountStash({ materials: { 985: 3, 984: 3 }, kafra: 50 });
    const result = craftForgeOre(stash, 7619)!;
    expect(result.materials).toEqual({ 7619: 1, 984: 3 });
    expect(result.kafra).toBe(0);
    expect(craftForgeOre(result, 7620)).toBeUndefined();
  });
});
