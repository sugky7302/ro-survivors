import { describe, expect, it } from 'vitest';
import { ALL_BUNDLE_TALENT_EXT_KEYS, TALENT_CATALOG, TALENT_EFFECT_DETAILS } from './index';

describe('戰鬥天賦效果', () => {
  it('效果對應既有天賦，逐階數值涵蓋每個可配置等級', () => {
    for (const [id, effect] of Object.entries(TALENT_EFFECT_DETAILS)) {
      const node = TALENT_CATALOG[id];
      expect(node, id).toBeDefined();
      for (const ranks of [effect.extByRank, effect.modHitByRank, effect.gearStat?.statByRank, effect.gearStat?.extByRank]) {
        if (ranks) expect(ranks, id).toHaveLength(node!.maxRank);
      }
    }
  });

  it('戰鬥鉤子的額外效果鍵不重複', () => {
    expect(new Set(ALL_BUNDLE_TALENT_EXT_KEYS).size).toBe(ALL_BUNDLE_TALENT_EXT_KEYS.length);
  });
});
