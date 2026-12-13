import { describe, expect, it } from 'vitest';
import { connectedWalkablePoints, groundChargeDistance, hasWalkableLine, nearestWalkablePoint, sweepGroundMotion } from './nearest-walkable';

describe('nearestWalkablePoint', () => {
  /** 僅開放中央矩形，便於核對邊界與搜尋次序。 */
  const isWalkable = (x: number, y: number): boolean => x >= 100 && x <= 200 && y >= 100 && y <= 200;

  it('原座標可行走時原樣回傳（原作 nearestWalkable 短路）', () => {
    expect(nearestWalkablePoint(isWalkable, 300, 300, 150, 150)).toEqual({ x: 150, y: 150 });
  });

  it('受阻時依方形外圈向外搜尋最近可行走格的格子中心（ta=32）', () => {
    // 點 (50,150) 所在格 (1,4)；環狀搜尋第一個可行走格是 (3,3)，中心 (112,112)。
    expect(nearestWalkablePoint(isWalkable, 300, 300, 50, 150)).toEqual({ x: 112, y: 112 });
  });

  it('完全沒有可行走點時回傳原座標', () => {
    const blocked = (): boolean => false;
    expect(nearestWalkablePoint(blocked, 300, 300, 50, 150)).toEqual({ x: 50, y: 150 });
  });
});

describe('遠程通視與傳送落點', () => {
  it('牆壁隔開時阻擋遠程，但傳送可選同一個相連區域內的落點', () => {
    const walkable = (x: number, y: number) => x < 64 || x >= 96 || y >= 64;
    expect(hasWalkableLine(walkable, 48, 48, 112, 48)).toBe(false);
    expect(connectedWalkablePoints(walkable, 160, 160, 48, 48)(112, 48)).toBe(true);
  });

  it('傳送排除不相連的可行走落點', () => {
    const walkable = (x: number) => x < 64 || x >= 96;
    expect(connectedWalkablePoints(walkable, 160, 160, 48, 48)(112, 48)).toBe(false);
  });
});

describe('地面位移', () => {
  const bounds = {
    width: 256, height: 256,
    /** 以一條封閉牆面驗證跨步推進不能跳過障礙。 */
    isWalkable: (x: number) => x < 64 || x >= 96,
  };
  it('滑動沿牆繼續，拉扯停在第一次碰撞前', () => {
    const start = { x: 60, y: 40 };
    const end = { x: 120, y: 100 };
    expect(sweepGroundMotion(bounds, start, end, false)).toEqual(start);
    const slide = sweepGroundMotion(bounds, start, end, true);
    expect(slide.x).toBeLessThan(64);
    expect(slide.y).toBeCloseTo(100);
  });

  it('衝鋒停在牆前最後一個安全取樣點', () => {
    expect(groundChargeDistance(bounds, { x: 40, y: 40 }, 0, 100)).toBe(16);
  });
});
