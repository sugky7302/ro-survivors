import { describe, expect, it } from 'vitest';
import { createMulberry32, createLcg } from './deterministic-rng';

describe('可還原的亂數流', () => {
  it('createMulberry32 為原作 GT 的 mulberry32，種子 42 的開頭序列', () => {
    const rng = createMulberry32(42);
    expect(rng()).toBeCloseTo(0.6011037519201636, 12);
    expect(rng()).toBeCloseTo(0.44829055899754167, 12);
    expect(rng()).toBeCloseTo(0.8524657934904099, 12);
    expect(rng()).toBeCloseTo(0.6697340414393693, 12);
  });

  it('線性同餘亂數保留種子 42 的前兩個狀態', () => {
    const stream = createLcg(42);
    expect(stream()).toBe(1083814273 / 4294967296);
    expect(stream()).toBe(378494188 / 4294967296);
  });

  for (const [mode, create] of [['lcg', createLcg], ['mulberry32', createMulberry32]] as const) {
    it(mode + ' 從已保存狀態繼續取樣', () => {
      const stream = create(0xffffffff);
      stream();
      const saved = stream.capture!();
      expect(saved.mode).toBe(mode);
      const restored = create(saved.state);
      expect([restored(), restored()]).toEqual([stream(), stream()]);
    });
  }
});
