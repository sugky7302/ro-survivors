import { describe, expect, it } from 'vitest';

import { breakJewelsInStash, craftTargetedJewelInStash } from './jeweler.rules';
import { normalizeAccountStash } from '../../inventory/account-stash';
import { JEWEL_CRAFT_DUST_COST, JEWEL_CRAFT_KAFRA_COST } from '../../jewels/jewels.catalog';

describe('widgets/jeweler 純規則', () => {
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
