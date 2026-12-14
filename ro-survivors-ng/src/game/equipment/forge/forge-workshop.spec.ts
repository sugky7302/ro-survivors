import { describe, expect, it } from 'vitest';

import { ForgeSocketKind } from '../forge-sockets.rules';
import { ForgeQuality } from '../forge.constants';
import { readForgeState, rollForgePilot } from '../forge.rules';
import {
  craftRune, openBlacksmithSocket, payForgeLock, payForgeReroll, settleForgeReroll,
} from './blacksmith.rules';
import { quoteTieredForgeCraft } from '../tiered-forge-craft.rules';
import { isAccountStashV1, normalizeAccountStash } from '../../inventory/account-stash';
import { affixTierBands } from '../../items/affix-tiers.rules';

/** 建立已解鎖兩條隨機詞條的稀有盾牌。 */
function makeWorkshopStock() {
  return normalizeAccountStash({
    kafra: 625, materials: { 1011: 10 },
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
  it('鎖定最多兩條，每條扣 13 點，解除免費', () => {
    const start = makeWorkshopStock();
    const locked = payForgeLock(start, start.inventory[0]!, 0)!;
    expect(locked.kafra).toBe(612);
    expect(readForgeState(locked.inventory[0]!)?.locks).toEqual([0]);
    expect(payForgeReroll(locked, locked.inventory[0]!, 0)).toBeUndefined();
    const second = payForgeLock(locked, locked.inventory[0]!, 1)!;
    expect(second.kafra).toBe(599);
    const unlocked = payForgeLock(second, second.inventory[0]!, 0)!;
    expect(unlocked.kafra).toBe(599);
    expect(readForgeState(unlocked.inventory[0]!)?.locks).toEqual([1]);
  });

  it('保留原值只扣一次款，重開後換詞最多五次', () => {
    const start = makeWorkshopStock();
    const uid = start.inventory[0]!.uid;
    const paid = payForgeReroll(start, start.inventory[0]!, 0, () => 0.55)!;
    const resumed = normalizeAccountStash(JSON.parse(JSON.stringify(paid)));
    expect(resumed.kafra).toBe(562);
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
      expect(stash.kafra).toBe(next.kafra);
    }
    expect(payForgeReroll(stash, stash.inventory[0]!, 0)).toBeUndefined();
  });
});

describe('新制開孔', () => {
  it('按序開孔、扣除材料與卡普拉點數，並保留既有符文', () => {
    const gear = rollForgePilot({ uid: 'socket-test', itemId: 2104, quality: ForgeQuality.Epic, cards: [], runes: ['poringGel'] }, () => 0)!;
    const stash = normalizeAccountStash({ inventory: [gear], materials: { 1011: 1, 985: 1 }, runeFragments: 4, kafra: 153 });
    const first = openBlacksmithSocket(stash, gear, ForgeSocketKind.Card, 'a', [])!;
    expect(first.inventory[0]?.cards).toEqual([null]);
    expect(first.materials[1011]).toBeUndefined();
    expect(openBlacksmithSocket(first, first.inventory[0]!, ForgeSocketKind.Card, 'a', [])).toBeUndefined();
    const second = openBlacksmithSocket(first, first.inventory[0]!, ForgeSocketKind.Jewel, 'a', [])!;
    expect(second).toBeUndefined();
    const third = openBlacksmithSocket(first, first.inventory[0]!, ForgeSocketKind.Rune, 'a', [])!;
    expect(third.inventory[0]).toMatchObject({ runes: ['poringGel', null] });
    expect(third).toMatchObject({ materials: { 985: 1 }, runeFragments: 0, kafra: 38 });
    expect(openBlacksmithSocket(stash, gear, ForgeSocketKind.Card, 'a', [{ id: 'b', equipped: { shield: gear.uid } }])).toBeUndefined();
  });
});

describe('合成符文', () => {
  it('扣除材料及費用並記錄首次取得，材料不足時保留原值', () => {
    const stash = normalizeAccountStash({ runeFragments: 8, kafra: 76 });
    const once = craftRune(stash, 'poringGel')!;
    const twice = craftRune(once, 'poringGel')!;
    expect(twice).toMatchObject({ runeFragments: 0, kafra: 0, runes: { poringGel: 2 }, runeCatalog: ['poringGel'] });
    expect(craftRune(twice, 'poringGel')).toBeUndefined();
    expect(stash.runeFragments).toBe(8);
  });
});

describe('已升階裝備的單條重擲', () => {
  it.each([false, true])('固定重擲當前詞綴的階級，保留其他欄位及鑲嵌（方案 C %s）', (forged) => {
    const [min, max] = affixTierBands('agi')![2]!;
    const gear = {
      uid: 'tiered', itemId: 2104, quality: ForgeQuality.Epic, refine: 7, cards: [4001], jewels: ['jewel'],
      runes: ['poringGel'], gearEffects: ['stigmata'],
      qualityUpgrade: { version: 1 as const, fixedCount: 1, randomCount: 2, socketQuality: 2 },
      affixes: [
        { stat: 'str', tier: 2, value: 5 },
        { stat: 'agi', tier: 3, value: max },
        { stat: 'skillLevel', value: 1, skill: 'bash' },
        { stat: 'vit', tier: 3, value: 7 },
      ],
      ...(forged && { forge: { version: 1, startQuality: 2, refineQuality: 3, tieredAffixes: true, rolls: [], failures: 0,
        rerollsUsed: 2 } }),
    };
    const start = normalizeAccountStash({ inventory: [gear], kafra: 125, materials: { 1011: 1 } });
    const item = start.inventory[0]!;
    const before = quoteTieredForgeCraft(item)!;
    expect(before.state.used).toBe(forged ? 2 : 0);
    expect(before.slots.map(({ index }) => index)).toEqual([0]);
    expect(before.slots[0]).toMatchObject({ tier: 3, min, max });
    expect(payForgeReroll(start, item, 1, () => 0)).toBeUndefined();
    expect(payForgeReroll({ ...start, kafra: 74 }, item, 0, () => 0)).toBeUndefined();

    const paid = payForgeReroll(start, item, 0, () => 0)!;
    expect(paid).toMatchObject({ kafra: 50, materials: {} });
    expect(paid.inventory[0]?.affixes).toEqual(item.affixes);
    const raw: unknown = JSON.parse(JSON.stringify(paid));
    expect(isAccountStashV1(raw)).toBe(true);
    if (!isAccountStashV1(raw)) throw new Error('新版鑄造存檔無法驗證。');
    const resumed = normalizeAccountStash(raw);
    const pending = quoteTieredForgeCraft(resumed.inventory[0]!)?.pending;
    expect(pending).toMatchObject({ index: 0, before: { stat: 'agi', tier: 3, value: max }, after: { stat: 'agi', tier: 3, value: min } });
    expect(payForgeReroll(resumed, resumed.inventory[0]!, 0)).toBeUndefined();
    expect(settleForgeReroll(resumed, item.uid, 0, 1)).toBeUndefined();
    expect(settleForgeReroll(resumed, item.uid, 0, null)?.inventory[0]?.affixes).toEqual(item.affixes);
    const done = settleForgeReroll(resumed, item.uid, 0, 0)!;
    expect(done).toMatchObject({ kafra: 50, materials: {} });
    expect(done.inventory[0]).toMatchObject({ refine: 7, quality: ForgeQuality.Epic, cards: gear.cards, jewels: gear.jewels,
      runes: gear.runes, gearEffects: gear.gearEffects, affixes: gear.affixes.map((affix, index) =>
        index === 1 ? { ...affix, value: min } : affix) });
    expect(quoteTieredForgeCraft(done.inventory[0]!)?.state.used).toBe(forged ? 3 : 1);
    expect(settleForgeReroll(done, item.uid, 0, 0)).toBeUndefined();
  });

  it('舊方案 C 保持三個分位候選與原扣費', () => {
    const stash = makeWorkshopStock();
    const gear = stash.inventory[0]!;
    const paid = payForgeReroll(stash, gear, 0, () => 0.35)!;
    expect(paid.kafra).toBe(562);
    expect(paid.materials[1011]).toBe(9);
    expect(readForgeState(paid.inventory[0]!)?.reroll?.choices).toHaveLength(3);
    expect(quoteTieredForgeCraft(paid.inventory[0]!)).toBeUndefined();
  });
});
