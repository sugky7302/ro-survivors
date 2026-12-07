import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  TOWER_THEME_GROUND_LIGHTS,
  applyThemeCellsToUvs,
  interpolateTerrainHeight,
  resolveTerrainTheme,
  roToWorld,
} from './terrain';
import { BILLBOARD_SCALE, SpriteBillboard, spriteFrameRect, spriteWorldSize } from './sprite-billboard';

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

  it('spriteWorldSize 依 BILLBOARD_SCALE 換算世界尺寸', () => {
    const size = spriteWorldSize(spriteFrameRect([0, 0, 44, 96, 22, 87]));
    expect(size.width).toBeCloseTo(44 * BILLBOARD_SCALE);
    expect(size.height).toBeCloseTo(96 * BILLBOARD_SCALE);
  });
});

describe('無盡之塔 6 主題切換純規則（E4）', () => {
  it('resolveTerrainTheme 查出 6 組塔主題對應的 cells 二進位檔', () => {
    const themes = [
      { id: 'prontera', cells: 'cells_prontera.bin' },
      { id: 'sewer', cells: 'cells_sewer.bin' },
      { id: 'sunken', cells: 'cells_sunken.bin' },
      { id: 'byalan', cells: 'cells_byalan.bin' },
      { id: 'payon', cells: 'cells_payon.bin' },
      { id: 'payon_cave', cells: 'cells_payon_cave.bin' },
    ];
    for (const entry of themes) {
      expect(resolveTerrainTheme(themes, entry.id)?.cells).toBe(entry.cells);
      expect(TOWER_THEME_GROUND_LIGHTS[entry.id]).toBeTypeOf('number');
    }
    expect(resolveTerrainTheme(themes, 'unknown')).toBeUndefined();
  });

  it('applyThemeCellsToUvs 依 cell 索引覆寫 UV 緩衝區', () => {
    const target = new Float32Array(16);
    const themeCells = new Float32Array([
      0, 0, 0, 0, 0, 0, 0, 0,
      0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8,
      0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9,
    ]);
    expect(applyThemeCellsToUvs(target, [1, 2], themeCells)).toBe(true);
    expect(target[0]).toBeCloseTo(0.1);
    expect(target[8]).toBeCloseTo(0.2);
    expect(target[15]).toBeCloseTo(0.9);
  });

  it('SpriteBillboard.setTexture 維持像素銳利（NearestFilter 且關閉 mipmap）', () => {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const billboard = new SpriteBillboard(canvas);
    billboard.setTexture(canvas);
    const mat = billboard.object3d.material as THREE.MeshBasicMaterial;
    expect(mat.map).toBeTruthy();
    expect(mat.map?.minFilter).toBe(THREE.NearestFilter);
    expect(mat.map?.magFilter).toBe(THREE.NearestFilter);
    expect(mat.map?.generateMipmaps).toBe(false);
    billboard.dispose();
  });
});
