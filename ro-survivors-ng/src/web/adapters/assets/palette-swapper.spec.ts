import { vi } from 'vitest';
import { applyPaletteRow, clampPaletteRow, SpriteAssetLoader } from '@web/adapters/assets';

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

  it('相同部件與調色盤列重複請求命中快取，不重複抓取或解碼 PNG', async () => {
    const loader = new SpriteAssetLoader(60_000);
    const spriteJson = {
      image: 'poring.png',
      frames: [[0, 0, 16, 16, 8, 16]],
      actions: { idle: { delay: 100, dirs: [[[0, 0, 0]]] } },
    };
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => spriteJson,
    } as Response);
    let decodeCount = 0;
    /** 模擬已載入的圖片，讓測試追蹤同一素材的解碼次數。 */
    class FakeImage {
      src = '';
      width = 16;
      height = 16;
      /** 累計解碼請求，供測試檢查是否重用載入結果。 */
      decode() {
        decodeCount++;
        return Promise.resolve();
      }
    }
    vi.stubGlobal('Image', FakeImage);
    try {
      const [first, second] = await Promise.all([
        loader.load('sprites/poring.json', 0, 'assets/'),
        loader.load('sprites/poring.json', 0, 'assets/'),
      ]);
      const third = await loader.load('sprites/poring.json', 0, 'assets/');
      expect(first).toBe(second);
      expect(third).toBe(first);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(decodeCount).toBe(1);
    } finally {
      loader.clear();
      fetchSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});
