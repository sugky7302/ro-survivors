import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '@entities/account-stash';
import { createCharacter, initialStats } from '@entities/character';
import { ForgeQuality, readForgeState, REFINE_ORE_IDS } from '@entities/item';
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
  it('排除新手裝、飾品、頭中與頭下，並正確預覽礦石與安全區', () => {
    const stash = normalizeAccountStash({
      materials: { [REFINE_ORE_IDS.phracon]: 5, [REFINE_ORE_IDS.emveretarcon]: 2 },
    });
    expect(isRefinableGear({ uid: 's', itemId: 1101, cards: [] }, 'c1')).toBe(false); // starter
    expect(isRefinableGear({ uid: 'a', itemId: 2629, cards: [] }, 'c1')).toBe(false); // acc
    expect(isRefinableGear({ uid: 'w', itemId: 1104, cards: [] }, 'c1')).toBe(true);

    const safePrev = getBlacksmithRefinePreview({ uid: 'w', itemId: 1104, refine: 3, cards: [] }, stash)!;
    expect(safePrev.canBreak).toBe(false);
    expect(safePrev.successRate).toBe(100);
    expect(safePrev.oreId).toBe(REFINE_ORE_IDS.phracon);

    const riskPrev = getBlacksmithRefinePreview({ uid: 'w', itemId: 1104, refine: 4, cards: [] }, stash)!;
    expect(riskPrev.canBreak).toBe(true);
    expect(riskPrev.successRate).toBe(90);
    expect(riskPrev.oreId).toBe(REFINE_ORE_IDS.emveretarcon);
  });

  it('精煉成功消耗礦石並升級；超過安全值失敗時爆裝並一併銷毀已插卡片', () => {
    const char = { ...makeChar(), equipped: { weapon: 'w1' } };
    const stash = normalizeAccountStash({
      inventory: [{ uid: 'w1', itemId: 1104, refine: 4, cards: [4001] }],
      materials: { [REFINE_ORE_IDS.emveretarcon]: 2 },
      cards: {},
    });

    const ok = performLocalRefine(char, stash, 'w1', [], () => 0.1);
    expect(ok.attempted).toBe(true);
    expect(ok.success).toBe(true);
    expect(ok.newRefine).toBe(5);
    expect(ok.stash.materials[REFINE_ORE_IDS.emveretarcon]).toBe(1);

    // 失敗爆裝（rng = 0.99 >= 80%）：裝備與已插卡片一併銷毀，不退回卡冊
    const fail = performLocalRefine(ok.character, ok.stash, 'w1', [], () => 0.99);
    expect(fail.attempted).toBe(true);
    expect(fail.success).toBe(false);
    expect(fail.destroyed).toBe(true);
    expect(fail.destroyedCards).toEqual([4001]);
    expect(fail.stash.cards[4001]).toBeUndefined();
    expect(fail.stash.inventory).toHaveLength(0);
    expect(fail.character.equipped['weapon']).toBeUndefined();
  });
});

describe('方案 C 鐵匠結算', () => {
  it('失敗僅消耗材料與 Zeny。第八次必定成功，重開保留相同候選', () => {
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
      expect(result.stash.materials[7619]).toBe(40 - (attempt + 1) * 4);
      expect(result.stash.kafra).toBe(5000 - (attempt + 1) * 500);
      stash = result.stash;
    }
    const promoted = performLocalRefine(char, stash, gear.uid, [], () => 0.99);
    expect(promoted).toMatchObject({ success: true, newRefine: 15 });
    const reopened = normalizeAccountStash(JSON.parse(JSON.stringify(promoted.stash)));
    const preview = getBlacksmithRefinePreview(reopened.inventory[0]!, reopened)!;
    expect(preview.forge?.state).toMatchObject({ failures: 0, pending: { level: 15 } });
    expect(preview.forge?.state.pending?.choices).toEqual(readForgeState(promoted.stash.inventory[0]!)?.pending?.choices);
    expect(performLocalRefine(char, reopened, gear.uid).stash).toBe(reopened);
    expect(settleForgeAffix(reopened, gear.uid, 14, 1)).toBeUndefined();
    const settled = settleForgeAffix(reopened, gear.uid, 15, 1)!;
    expect(readForgeState(settled.inventory[0]!)?.pending).toBeUndefined();
    expect(settled.inventory[0]).toMatchObject({ cards: gear.cards, jewels: gear.jewels, quality: ForgeQuality.Heirloom });
    expect(settled.kafra).toBe(1000);
    expect(settled.materials).toEqual({ 7619: 8 });
    expect(settleForgeAffix(settled, gear.uid, 15, 1)).toBeUndefined();
  });

  it('以三枚同種一般礦與 50 卡普拉點數 合成濃縮礦', () => {
    const stash = normalizeAccountStash({ materials: { 985: 3, 984: 3 }, kafra: 50 });
    const result = craftForgeOre(stash, 7619)!;
    expect(result.materials).toEqual({ 7619: 1, 984: 3 });
    expect(result.kafra).toBe(0);
    expect(craftForgeOre(result, 7620)).toBeUndefined();
  });
});
