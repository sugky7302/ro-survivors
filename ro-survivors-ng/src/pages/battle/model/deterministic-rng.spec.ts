import { describe, expect, it } from 'vitest';
import { createMulberry32, towerFloorCardSeed } from './deterministic-rng';

describe('deterministic-rng（原作 GT / sw）', () => {
  it('createMulberry32 為原作 GT 的 mulberry32，種子 42 的開頭序列', () => {
    const rng = createMulberry32(42);
    expect(rng()).toBeCloseTo(0.6011037519201636, 12);
    expect(rng()).toBeCloseTo(0.44829055899754167, 12);
    expect(rng()).toBeCloseTo(0.8524657934904099, 12);
    expect(rng()).toBeCloseTo(0.6697340414393693, 12);
  });

  it('樓層固定種子 = baseSeed ^ Math.imul(floor, 2654435761)', () => {
    expect(towerFloorCardSeed(42, 1)).toBe(2654435739);
    expect(towerFloorCardSeed(42, 2)).toBe(1013904200);
    expect(towerFloorCardSeed(42, 3)).toBe(3668340025);
    // 不同樓層不同種子
    expect(towerFloorCardSeed(42, 1)).not.toBe(towerFloorCardSeed(42, 2));
  });
});
