import { describe, expect, it } from 'vitest';
import { isWalkableCell, nearestWalkableCell, type WalkGrid } from './walk-grid';

function grid(width: number, height: number, cellSize: number, walkable: Array<[number, number]>): WalkGrid {
  const mask = new Uint8Array(width * height);
  for (const [x, y] of walkable) mask[y * width + x] = 1;
  return { width, height, cellSize, mask };
}

describe('walk-grid', () => {
  const g = grid(3, 3, 32, [[1, 1], [1, 2], [2, 2]]);

  it('isWalkableCell：可行走格回傳 true', () => {
    expect(isWalkableCell(g, 32.5, 32.5)).toBe(true);   // 格 (1,1)
    expect(isWalkableCell(g, 0, 0)).toBe(false);        // 格 (0,0)
  });

  it('nearestWalkableCell：原座標可行走則原樣回傳', () => {
    expect(nearestWalkableCell(g, 40, 40)).toEqual({ x: 40, y: 40 });
  });

  it('nearestWalkableCell：不可走則回傳最近格中心', () => {
    // (0,0) 不可走，最近可行走格是 (1,1) → 中心 (48, 48)
    expect(nearestWalkableCell(g, 0, 0)).toEqual({ x: 48, y: 48 });
  });

  it('nearestWalkableCell：超出範圍時回傳原座標', () => {
    const empty = grid(2, 2, 32, []);
    expect(nearestWalkableCell(empty, 100, 100)).toEqual({ x: 100, y: 100 });
  });
});
