import { describe, expect, it } from 'vitest';
import { CART_DUST_SLOW_FRAME_MS } from './skill-deity-effects';

describe('CART_DUST_SLOW_FRAME_MS（塵土緩速逐幀套用）', () => {
  it('塵土緩速以 30 fps 逐幀套用，而非每 150 ms 刷新', () => {
    expect(CART_DUST_SLOW_FRAME_MS).toBe(33);
    expect(CART_DUST_SLOW_FRAME_MS).toBeLessThan(150);
  });
});
