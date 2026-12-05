import { describe, expect, it } from 'vitest';
import { interpolateTerrainHeight, roToWorld } from './terrain';
import { spriteFrameRect } from './sprite-billboard';

describe('interpolateTerrainHeight', () => {
  it('四角高度做雙線性內插', () => {
    const heights = new Float32Array([0, 1, 2, 3]);
    expect(interpolateTerrainHeight(heights, 1, 1, 0, 0)).toBeCloseTo(0);
    expect(interpolateTerrainHeight(heights, 1, 1, 0.5, 0.5)).toBeCloseTo(1.5);
    expect(interpolateTerrainHeight(heights, 1, 1, 1, 1)).toBeCloseTo(3);
  });

  it('超出範圍時夾回邊界', () => {
    const heights = new Float32Array([0, 1, 2, 3]);
    expect(interpolateTerrainHeight(heights, 1, 1, 99, 99)).toBeCloseTo(3);
  });
});

describe('roToWorld', () => {
  it('把 RO 座標平移到世界中心', () => {
    expect(roToWorld(0, 0, 4096, 4096)).toEqual({ x: 2048, y: 2048 });
    expect(roToWorld(141, 378, 4096, 4096)).toEqual({ x: 2189, y: 2426 });
  });
});

describe('spriteFrameRect', () => {
  it('轉換影格陣列為矩形', () => {
    expect(spriteFrameRect([10, 20, 30, 40, 5, 6])).toEqual({
      x: 10,
      y: 20,
      w: 30,
      h: 40,
      originX: 5,
      originY: 6,
    });
  });
});
