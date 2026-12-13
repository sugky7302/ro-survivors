import { describe, expect, it } from 'vitest';
import { clampToBounds, isWalkable, type WalkMask } from './collision';

/** 只開放測試指定的格子，用來驗證遮罩邊界。 */
function mask(width: number, height: number, walkable: Array<[number, number]>): WalkMask {
  const cells = new Uint8Array(width * height);
  for (const [x, y] of walkable) cells[y * width + x] = 1;
  return { width, height, cells };
}

describe('collision 純規則', () => {
  const m = mask(3, 3, [
    [1, 1],
    [2, 2],
  ]);

  it('可行走的格子回傳 true', () => {
    expect(isWalkable(m, 1.2, 1.8)).toBe(true);
  });

  it('不可行走的格子回傳 false', () => {
    expect(isWalkable(m, 0, 0)).toBe(false);
  });

  it('超出範圍視為不可行走', () => {
    expect(isWalkable(m, -1, 0)).toBe(false);
    expect(isWalkable(m, 3, 0)).toBe(false);
  });

  it('clampToBounds 把座標夾回範圍內', () => {
    expect(clampToBounds(m, -5, 99)).toEqual({ x: 0, y: 2 });
    expect(clampToBounds(m, 1, 1)).toEqual({ x: 1, y: 1 });
  });
});
