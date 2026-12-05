import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '@entities/account-stash';
import { JEWEL_CRAFT_DUST_COST, JEWEL_CRAFT_KAFRA_COST } from '@entities/jewel';
import {
  breakJewelsInStash,
  craftTargetedJewelInStash,
  isJewelSocketableGear,
  socketOrRemoveJewelOnGear,
} from '../index';

describe('widgets/jeweler 純規則', () => {
  it('僅允許 Tier 3+ 已鑑定裝備開孔並支援覆蓋銷毀舊寶石', () => {
    expect(isJewelSocketableGear({ uid: 't2', itemId: 1104, tier: 2, quality: 4, cards: [] })).toBe(false);
    expect(isJewelSocketableGear({ uid: 't3', itemId: 1104, tier: 3, quality: 3, cards: [] })).toBe(true);

    const stash = normalizeAccountStash({
      inventory: [{ uid: 't3', itemId: 1104, tier: 3, quality: 5, cards: [] }],
      jewels: { 'g.str.2': 1, 'r.bash.3': 1 },
    });

    // 鑲入第一顆至孔 0
    const s1 = socketOrRemoveJewelOnGear(stash, 't3', 0, 'g.str.2');
    expect(s1.ok).toBe(true);
    expect(s1.stash.jewels?.['g.str.2']).toBeUndefined();
    expect(s1.stash.inventory[0]?.jewels).toEqual(['g.str.2', null]);

    // 覆蓋孔 0，原 g.str.2 直接銷毀不退回庫存
    const s2 = socketOrRemoveJewelOnGear(s1.stash, 't3', 0, 'r.bash.3');
    expect(s2.ok).toBe(true);
    expect(s2.destroyedOldKey).toBe('g.str.2');
    expect(s2.stash.jewels?.['g.str.2']).toBeUndefined();
    expect(s2.stash.inventory[0]?.jewels).toEqual(['r.bash.3', null]);
  });

  it('拆解寶石轉換為 Gem dust 並支援指定顏色與屬性打造', () => {
    const stash = normalizeAccountStash({
      jewels: { 'g.str.0': 2, 'o.crit.4': 1 },
      dust: 0,
      kafra: 1500,
    });
    const broken = breakJewelsInStash(stash, { 'g.str.0': 2, 'o.crit.4': 1 });
    expect(broken.ok).toBe(true);
    expect(broken.dustGained).toBe(20 * 2 + 160);
    expect(broken.stash.dust).toBe(200);

    const crafted = craftTargetedJewelInStash(broken.stash, 'y', 'bash', 'reach', () => 0.99);
    expect(crafted.ok).toBe(true);
    expect(crafted.jewelKey).toBe('y.bash.reach.4');
    expect(crafted.stash.dust).toBe(200 - JEWEL_CRAFT_DUST_COST);
    expect(crafted.stash.kafra).toBe(1500 - JEWEL_CRAFT_KAFRA_COST);
    expect(crafted.stash.jewels?.['y.bash.reach.4']).toBe(1);
  });
});
