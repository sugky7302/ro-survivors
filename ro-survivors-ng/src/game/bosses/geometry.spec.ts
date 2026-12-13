import { describe, expect, it } from 'vitest';

import type { BattleBossArea } from '../events/combat';
import { isInsideBossArea } from './geometry';

describe('頭目環形預警命中判定', () => {
  const ring: BattleBossArea = { kind: 'ring', x: 100, y: 100, innerRadius: 160, radius: 320 };

  it('在內外邊緣保留 10 單位玩家碰撞半徑', () => {
    expect(isInsideBossArea(ring, 250, 100)).toBe(false);
    expect(isInsideBossArea(ring, 251, 100)).toBe(true);
    expect(isInsideBossArea(ring, 429, 100)).toBe(true);
    expect(isInsideBossArea(ring, 430, 100)).toBe(false);
  });

  it('內半徑為零時，中心也在第一波的命中範圍', () => {
    expect(isInsideBossArea({ ...ring, innerRadius: 0, radius: 160 }, 100, 100)).toBe(true);
  });
});
