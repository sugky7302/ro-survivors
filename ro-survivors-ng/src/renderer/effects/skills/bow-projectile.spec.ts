import { expect, it } from 'vitest';
import { createBowProjectileGeometry, createBowProjectileTexture } from './bow-projectile';

it('弓箭在暗地形保留明亮箭桿、箭頭和尾羽，短光尾只向後淡出', () => {
  const texture = createBowProjectileTexture();
  const plane = createBowProjectileGeometry();
  try {
    const { data, width } = texture.image;
    /** 以原箭身左緣為起點，負座標表示箭後的光尾。 */
    const pixel = (x: number, y: number) => {
      const offset = (y * width + width - 36 + x) * 4;
      return Array.from((data as Uint8Array).subarray(offset, offset + 4));
    };
    expect(pixel(30, 4)).toEqual([229, 250, 255, 255]);
    expect(pixel(16, 5)).toEqual([255, 252, 224, 255]);
    expect(pixel(16, 4)).toEqual([255, 203, 48, 255]);
    expect(pixel(5, 4)).toEqual([255, 154, 65, 255]);
    expect(pixel(16, 3)[0]).toBeLessThan(80);
    expect(pixel(16, 2)[3]).toBe(0);
    expect(pixel(35, 5)[3]).toBe(255);
    expect(pixel(-16, 5)[3]).toBe(0);
    expect(pixel(-8, 5)[3]).toBeLessThan(pixel(-1, 5)[3]);
    expect(pixel(-1, 5)[3]).toBeLessThan(180);
    expect(pixel(-1, 2)[3]).toBeLessThan(pixel(-1, 5)[3]);
    plane.computeBoundingBox();
    expect(plane.boundingBox!.max.x).toBe(27);
    expect(plane.boundingBox!.min.x).toBe(-51);
  } finally {
    texture.dispose();
    plane.dispose();
  }
});
