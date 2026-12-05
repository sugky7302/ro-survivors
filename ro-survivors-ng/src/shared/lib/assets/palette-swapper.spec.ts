import { applyPaletteRow, clampPaletteRow } from './index';

describe('assets/palette-swapper', () => {
  it('將非透明索引像素置換為指定 256 色調色盤 RGB 並保持透明像素不變', () => {
    // 2x1 影像：第 1 像素為透明（索引 1），第 2 像素為不透明（索引 2）
    const indexPixels = new Uint8ClampedArray([
      1, 0, 0, 0,
      2, 0, 0, 255,
    ]);
    // 3 色調色盤列（索引 0、1、2）
    const paletteRow = new Uint8ClampedArray([
      0, 0, 0, 255,
      255, 0, 0, 255,
      12, 34, 56, 255,
    ]);

    const result = applyPaletteRow(indexPixels, paletteRow);
    expect(Array.from(result)).toEqual([
      0, 0, 0, 0,
      12, 34, 56, 255,
    ]);
  });

  it('將調色盤列號夾限在有效範圍內', () => {
    expect(clampPaletteRow(-5, 9)).toBe(0);
    expect(clampPaletteRow(3.8, 9)).toBe(3);
    expect(clampPaletteRow(20, 9)).toBe(8);
    expect(clampPaletteRow(Number.NaN, 9)).toBe(0);
    expect(clampPaletteRow(2, 0)).toBe(0);
  });
});
