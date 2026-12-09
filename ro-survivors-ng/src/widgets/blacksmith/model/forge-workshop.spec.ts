import { describe, expect, it } from 'vitest';
import { normalizeAccountStash } from '@entities/account-stash';
import { ForgeQuality, ForgeSocketKind, readForgeState, rollForgePilot } from '@entities/item';
import { craftRune, openBlacksmithSocket, payForgeLock, payForgeReroll, settleForgeReroll } from './blacksmith.rules';

/** 建立已解鎖兩條隨機詞條的稀有盾牌。 */
function makeWorkshopStock() {
  return normalizeAccountStash({
    zeny: 5000, materials: { 1011: 10 },
    inventory: [{
      uid: 'test-shield', itemId: 2104, cards: [], quality: 2, refine: 0,
      forge: {
        version: 1, startQuality: 2, failures: 0,
        rolls: ['str', 'dex'].map((stat) => ({stat, valueRoll: 0.3, tierRoll: 0.2})),
      },
    }],
  });
}

describe('鐵匠鑄造', () => {
  it('鎖定最多兩條，每條扣 100 Zeny，解除免費', () => {
    const start = makeWorkshopStock();
    const locked = payForgeLock(start, start.inventory[0]!, 0)!;
    expect(locked.zeny).toBe(4900);
    expect(readForgeState(locked.inventory[0]!)?.locks).toEqual([0]);
    expect(payForgeReroll(locked, locked.inventory[0]!, 0)).toBeUndefined();
    const second = payForgeLock(locked, locked.inventory[0]!, 1)!;
    expect(second.zeny).toBe(4800);
    const unlocked = payForgeLock(second, second.inventory[0]!, 0)!;
    expect(unlocked.zeny).toBe(4800);
    expect(readForgeState(unlocked.inventory[0]!)?.locks).toEqual([1]);
  });

  it('保留原值只扣一次款，重開後換詞最多五次', () => {
    const start = makeWorkshopStock();
    const uid = start.inventory[0]!.uid;
    const paid = payForgeReroll(start, start.inventory[0]!, 0, () => 0.55)!;
    const resumed = normalizeAccountStash(JSON.parse(JSON.stringify(paid)));
    expect(resumed.zeny).toBe(4500);
    expect(resumed.materials[1011]).toBe(9);
    expect(readForgeState(resumed.inventory[0]!)?.reroll).toEqual(readForgeState(paid.inventory[0]!)?.reroll);
    expect(payForgeReroll(resumed, resumed.inventory[0]!, 0)).toBeUndefined();
    let stash = settleForgeReroll(resumed, uid, 0, null)!;
    expect(readForgeState(stash.inventory[0]!)?.rerollsUsed ?? 0).toBe(0);
    expect(settleForgeReroll(stash, uid, 0, null)).toBeUndefined();
    for (let count = 1; count <= 5; count++) {
      const previous = readForgeState(stash.inventory[0]!)!.rolls[0]!;
      const next = payForgeReroll(stash, stash.inventory[0]!, 0, () => 0.55)!;
      const state = readForgeState(next.inventory[0]!)!;
      const replacement = state.reroll!.choices.findIndex((roll) => roll.stat !== previous.stat || roll.skill !== previous.skill);
      stash = settleForgeReroll(next, uid, 0, replacement)!;
      expect(readForgeState(stash.inventory[0]!)?.rerollsUsed).toBe(count);
      expect(stash.zeny).toBe(next.zeny);
    }
    expect(payForgeReroll(stash, stash.inventory[0]!, 0)).toBeUndefined();
  });
});

describe('新制開孔', () => {
  it('按序開孔、扣除材料與 Zeny，並保留既有符文', () => {
    const gear = rollForgePilot({ uid: 'socket-test', itemId: 2104, quality: ForgeQuality.Epic, cards: [], runes: ['poringGel'] }, () => 0)!;
    const stash = normalizeAccountStash({ inventory: [gear], materials: { 1011: 1, 985: 1 }, runeFragments: 4, zeny: 1220 });
    const first = openBlacksmithSocket(stash, gear, ForgeSocketKind.Card, 'a', [])!;
    expect(first.inventory[0]?.cards).toEqual([null]);
    expect(first.materials[1011]).toBeUndefined();
    expect(openBlacksmithSocket(first, first.inventory[0]!, ForgeSocketKind.Card, 'a', [])).toBeUndefined();
    const second = openBlacksmithSocket(first, first.inventory[0]!, ForgeSocketKind.Jewel, 'a', [])!;
    const third = openBlacksmithSocket(second, second.inventory[0]!, ForgeSocketKind.Rune, 'a', [])!;
    expect(third.inventory[0]).toMatchObject({ jewels: [null], runes: ['poringGel', null] });
    expect(third).toMatchObject({ materials: {}, runeFragments: 0, zeny: 0 });
    expect(openBlacksmithSocket(stash, gear, ForgeSocketKind.Card, 'a', [{ id: 'b', equipped: { shield: gear.uid } }])).toBeUndefined();
  });
});

describe('合成符文', () => {
  it('扣除材料及費用並記錄首次取得，材料不足時保留原值', () => {
    const stash = normalizeAccountStash({ runeFragments: 8, zeny: 600 });
    const once = craftRune(stash, 'poringGel')!;
    const twice = craftRune(once, 'poringGel')!;
    expect(twice).toMatchObject({ runeFragments: 0, zeny: 0, runes: { poringGel: 2 }, runeCatalog: ['poringGel'] });
    expect(craftRune(twice, 'poringGel')).toBeUndefined();
    expect(stash.runeFragments).toBe(8);
  });
});
