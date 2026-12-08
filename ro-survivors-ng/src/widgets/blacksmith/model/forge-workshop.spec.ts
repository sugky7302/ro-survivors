import { describe, expect, it } from 'vitest';
import { normalizeAccountStash } from '@entities/account-stash';
import { readForgeState } from '@entities/item';
import { payForgeLock, payForgeReroll, settleForgeReroll } from './blacksmith.rules';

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
