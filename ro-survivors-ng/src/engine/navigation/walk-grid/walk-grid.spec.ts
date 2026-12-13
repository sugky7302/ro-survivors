import { describe, expect, it } from 'vitest';
import { cellIndexOf, isWalkableCell, nearestWalkableCell, pathTo, type WalkGrid } from './walk-grid';

/** 僅開放測試指定的格子，其餘格子皆不可通行。 */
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

describe('walk-grid pathTo', () => {
  it('直線可達時回傳單一路徑點（終點）', () => {
    // 5×5 全可走
    const g = grid(5, 5, 32, Array.from({ length: 25 }, (_, i) => [i % 5, Math.floor(i / 5)]));
    const path = pathTo(g, 16, 16, 112, 16);
    expect(path).toEqual([{ x: 112, y: 16 }]);
  });

  it('繞過障礙：有牆時回傳多個路徑點', () => {
    // 3×5，中柱 (1,1..3) 為牆；起點 (0,1) → 終點 (2,1)，直線被 (1,1) 擋住。
    const walkable: Array<[number, number]> = [];
    for (let y = 0; y < 5; y++) {
      for (let x = 0; x < 3; x++) {
        if (x === 1 && y >= 1 && y <= 3) continue;
        walkable.push([x, y]);
      }
    }
    const g = grid(3, 5, 32, walkable);
    const path = pathTo(g, 16, 48, 80, 48)!; // (0,1) → (2,1)
    expect(path).not.toBeNull();
    expect(path.length).toBeGreaterThan(1);
    // 所有路徑點都必須可行走
    for (const p of path) expect(isWalkableCell(g, p.x, p.y)).toBe(true);
  });

  it('終點不可走時回傳 null（呼叫端要先 nearestWalkable）', () => {
    const g = grid(3, 3, 32, [[0, 0], [1, 0], [0, 1]]);
    expect(pathTo(g, 16, 16, 80, 80)).toBeNull(); // 終點 (2,2) 不可走
  });

  it('無路徑（起點與終點被牆隔開）回傳 null', () => {
    const g = grid(3, 3, 32, [[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2]]);
    expect(pathTo(g, 16, 16, 80, 16)).toBeNull();
  });
});

describe('walk-grid origin 偏移', () => {
  it('有 origin 時 cellIndexOf/isWalkableCell/pathTo 都減掉 origin', () => {
    // 3×3 全可走，origin = (100, 50)，cellSize 32。
    const mask = new Uint8Array(9).fill(1);
    const g = { width: 3, height: 3, cellSize: 32, mask, originX: 100, originY: 50 };
    // 世界座標 (100,50) → 格 (0,0)
    expect(cellIndexOf(g, 100, 50)).toBe(0);
    expect(isWalkableCell(g, 100, 50)).toBe(true);
    // 世界座標 (196,50) → 格 (3,0) 出界 → 不可走
    expect(isWalkableCell(g, 196, 50)).toBe(false);
    // pathTo 路徑點與 isWalkable 一致（格中心含 origin）
    const path = pathTo(g, 116, 66, 164, 66)!; // (0,0)→(2,0) 中心
    expect(path).not.toBeNull();
    for (const p of path) expect(isWalkableCell(g, p.x, p.y)).toBe(true);
    expect(path[path.length - 1]).toEqual({ x: 164, y: 66 });
  });
});

describe('八方向尋路相容性', () => {
  it('兩側都被封鎖時不可斜穿牆角', () => {
    expect(pathTo(grid(2, 2, 32, [[0, 0], [1, 1]]), 16, 16, 48, 48)).toBeNull();
  });

  it('上下等距時優先向下，平滑後省略中間直線格', () => {
    const around = grid(3, 3, 32, [
      [0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [0, 2], [1, 2], [2, 2],
    ]);
    expect(pathTo(around, 16, 48, 80, 48)).toEqual([
      { x: 16, y: 80 }, { x: 80, y: 80 }, { x: 80, y: 48 },
    ]);
  });
});
