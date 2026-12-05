import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '@entities/account-stash';
import { createCharacter, initialStats } from '@entities/character';
import { REFINE_ORE_IDS } from '@entities/item';
import {
  getBlacksmithRefinePreview,
  isRefinableGear,
  performLocalRefine,
} from '../index';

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
