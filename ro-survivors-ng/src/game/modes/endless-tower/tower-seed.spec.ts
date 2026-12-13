import { describe, expect, it } from 'vitest';
import { createMulberry32 } from '@engine';
import { towerFloorCardSeed } from './tower-seed';

describe('塔樓抽卡種子', () => {
  it('用相同種子重新進入同一層時，其他樓層的抽卡不影響亂數序列', () => {
    const first = createMulberry32(towerFloorCardSeed(42, 1));
    const sequence = [first(), first()];
    const second = createMulberry32(towerFloorCardSeed(42, 2));
    expect(second()).not.toBe(sequence[0]);
    const replay = createMulberry32(towerFloorCardSeed(42, 1));
    expect([replay(), replay()]).toEqual(sequence);
  });

  it('樓層固定種子 = baseSeed ^ Math.imul(floor, 2654435761)', () => {
    expect(towerFloorCardSeed(42, 1)).toBe(2654435739);
    expect(towerFloorCardSeed(42, 2)).toBe(1013904200);
    expect(towerFloorCardSeed(42, 3)).toBe(3668340025);
    // 不同樓層不同種子
    expect(towerFloorCardSeed(42, 1)).not.toBe(towerFloorCardSeed(42, 2));
  });
});
