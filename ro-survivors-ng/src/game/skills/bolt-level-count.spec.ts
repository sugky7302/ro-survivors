import { describe, expect, it } from 'vitest';

import { boltLevelCount } from './skill-modifiers';

describe('元素箭隨等級多發', () => {
  it('Lv.1 不加，之後每 2 級 +1 發，三招相同', () => {
    for (const id of ['firebolt', 'coldbolt', 'lightning']) {
      expect([1, 2, 3, 4, 5, 8, 10].map(level => boltLevelCount(id, level))).toEqual([0, 0, 1, 1, 2, 3, 4]);
    }
  });

  it('其他技能不受影響', () => {
    expect(boltLevelCount('phantasmic_arrow', 10)).toBe(0);
  });
});
