import { describe, expect, it } from 'vitest';

import { getGearEffect } from '../equipment/gear-effects.catalog';
import { rollDroppedGearInstance } from './loot-system';

/** 依序回傳固定亂數，讓掉落結果可重現。 */
function seeded(seed = 12345): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 產生一件指定品質的掉落，最後兩個參數控制新旗標。 */
function roll(quality: number, gearEffectRules?: 1) {
  return rollDroppedGearInstance({
    uid: 'gear-1', itemId: 1101, quality, tier: 3, itemLevel: 60,
    affixPoolRules: 2, affixTierRules: 1,
    ...(gearEffectRules ? { gearEffectRules } : {}),
    rng: seeded(),
  });
}

describe('掉落帶入裝備效果', () => {
  it('沒有旗標時不產生效果（舊續玩與舊重播）', () => {
    expect(roll(5).gearEffects).toBeUndefined();
    expect(roll(4).gearEffects).toBeUndefined();
  });

  it('新局遺物帶 1 個小幅與 1 個改變玩法效果', () => {
    const gear = roll(5, 1);
    expect(gear.gearEffects).toHaveLength(2);
    expect(gear.gearEffects!.map((id) => getGearEffect(id)?.kind).sort()).toEqual(['gameplay', 'minor']);
  });

  it('新局傳說只帶 1 個小幅效果', () => {
    const gear = roll(4, 1);
    expect(gear.gearEffects).toHaveLength(1);
    expect(getGearEffect(gear.gearEffects![0]!)?.kind).toBe('minor');
  });

  it('未達傳說品質不帶效果', () => {
    expect(roll(3, 1).gearEffects).toBeUndefined();
  });

  it('同一亂數序列得到相同結果', () => {
    expect(roll(5, 1).gearEffects).toEqual(roll(5, 1).gearEffects);
  });
});
