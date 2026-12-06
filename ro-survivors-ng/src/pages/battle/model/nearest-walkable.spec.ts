import { describe, expect, it } from 'vitest';
import { nearestWalkablePoint } from './nearest-walkable';

describe('nearestWalkablePoint', () => {
  const isWalkable = (x: number, y: number): boolean => x >= 100 && x <= 200 && y >= 100 && y <= 200;

  it('原座標可行走時原樣回傳（原作 nearestWalkable 短路）', () => {
    expect(nearestWalkablePoint(isWalkable, 300, 300, 150, 150)).toEqual({ x: 150, y: 150 });
  });

  it('受阻時依曼哈頓環向外搜尋最近可行走格的格子中心（ta=32）', () => {
    // 點 (50,150) 所在格 (1,4)；環狀搜尋第一個可行走格是 (3,3)，中心 (112,112)。
    expect(nearestWalkablePoint(isWalkable, 300, 300, 50, 150)).toEqual({ x: 112, y: 112 });
  });

  it('完全沒有可行走點時回傳原座標', () => {
    const blocked = (): boolean => false;
    expect(nearestWalkablePoint(blocked, 300, 300, 50, 150)).toEqual({ x: 50, y: 150 });
  });
});
