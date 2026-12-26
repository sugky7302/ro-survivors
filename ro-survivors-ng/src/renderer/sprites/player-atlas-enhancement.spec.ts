import { afterEach, describe, expect, it, vi } from 'vitest';
import { acquirePlayerAtlas, playerAtlasUsage } from './player-atlas-enhancement';
import type { SpriteAsset } from '../resources/sprite.types';

/** 建立兩個相鄰的圖格，保留負錨點與鏡射旗標供對齊測試。 */
function makeAsset(width = 4, height = 2): SpriteAsset {
  return {
    image: { width, height } as HTMLImageElement,
    data: { frames: [[0, 0, 2, 2, -4, 2, 0, 1], [2, 0, 2, 2, 1, 0]], actions: {} },
  };
}

/** 模擬逐格讀取與寫回，讓無畫布的測試環境也能核對實際像素。 */
function mockCanvas() {
  const ctx = {
    drawImage: vi.fn(),
    getImageData: vi.fn((x: number) => ({
      width: 2, height: 2,
      data: new Uint32Array(x ? [4, 5, 6, 7] : [1, 2, 2, 3]),
    })),
    createImageData: vi.fn((w: number, h: number) => ({ data: new Uint32Array(w * h) })),
    putImageData: vi.fn<(tile: { data: Uint32Array }, x: number, y: number) => void>(),
  };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
  return ctx;
}

afterEach(() => {
  vi.unstubAllGlobals();
  expect(playerAtlasUsage()).toEqual({ activeBytes: 0, reservedBytes: 0 });
});

describe('角色二倍圖集', () => {
  it('以透明邊界逐格放大，保留原圖、裁切資料、鏡射與錨點', async () => {
    const ctx = mockCanvas();
    const asset = makeAsset();
    const lease = acquirePlayerAtlas(asset, 8);
    expect(lease.image).toBeUndefined();
    expect(await lease.ready).toMatchObject({ width: 8, height: 4 });
    expect(ctx.getImageData.mock.calls).toEqual([[0, 0, 2, 2], [2, 0, 2, 2]]);
    expect(ctx.putImageData.mock.calls[1].slice(1)).toEqual([4, 0]);
    expect([...ctx.putImageData.mock.calls[0][0].data]).toEqual([
      0, 1, 2, 0,
      1, 2, 2, 2,
      2, 2, 2, 3,
      0, 2, 3, 0,
    ]);
    expect(asset).toEqual(makeAsset());
    lease.release();
  });

  it('共用同一張畫布，最後一次歸還才清空像素並允許重建', async () => {
    const ctx = mockCanvas();
    const asset = makeAsset();
    const first = acquirePlayerAtlas(asset);
    const second = acquirePlayerAtlas(asset);
    expect(playerAtlasUsage()).toEqual({ activeBytes: 0, reservedBytes: 128 });
    const image = await first.ready;
    expect(await second.ready).toBe(image);
    expect(playerAtlasUsage()).toEqual({ activeBytes: 128, reservedBytes: 128 });
    first.release();
    first.release();
    expect(first.image).toBeUndefined();
    expect(second.image?.width).toBe(8);
    second.release();
    expect(image?.width).toBe(0);
    const third = acquirePlayerAtlas(asset);
    expect(await third.ready).not.toBe(image);
    expect(ctx.drawImage).toHaveBeenCalledTimes(2);
    third.release();
  });

  it('取消最後一位使用者的待辦工作，避免讀取原圖', async () => {
    const ctx = mockCanvas();
    const lease = acquirePlayerAtlas(makeAsset());
    lease.release();
    expect(await lease.ready).toBeUndefined();
    expect(ctx.drawImage).not.toHaveBeenCalled();
  });

  it('依裝置貼圖上限、總預算與低記憶體狀態回退', async () => {
    const ctx = mockCanvas();
    vi.stubGlobal('navigator', { deviceMemory: 8 });
    const full = acquirePlayerAtlas(makeAsset(2048, 2048));
    expect(playerAtlasUsage().reservedBytes).toBe(64 * 1024 * 1024);
    const overBudget = acquirePlayerAtlas(makeAsset());
    full.release();
    expect(await overBudget.ready).toBeUndefined();
    expect(await acquirePlayerAtlas(makeAsset(), 7).ready).toBeUndefined();
    expect(await acquirePlayerAtlas(makeAsset(4097, 2)).ready).toBeUndefined();
    vi.stubGlobal('navigator', { deviceMemory: 2 });
    expect(await acquirePlayerAtlas(makeAsset()).ready).toBeUndefined();
    expect(ctx.drawImage).not.toHaveBeenCalled();
  });

  it('裝置記憶體為 4 GiB 或未知時，分別限制為 24 或 32 MiB', async () => {
    mockCanvas();
    for (const [memory, height] of [[4, 768], [undefined, 1024]] as const) {
      vi.stubGlobal('navigator', { deviceMemory: memory });
      const full = acquirePlayerAtlas(makeAsset(2048, height));
      const extra = acquirePlayerAtlas(makeAsset());
      expect(playerAtlasUsage().reservedBytes).toBe(2048 * height * 16);
      full.release();
      expect(await extra.ready).toBeUndefined();
    }
  });

  it('同一位使用者提早歸還時，其他使用者仍可取得圖集', async () => {
    mockCanvas();
    const asset = makeAsset();
    const first = acquirePlayerAtlas(asset);
    const second = acquirePlayerAtlas(asset);
    first.release();
    expect(await first.ready).toBeUndefined();
    expect(await second.ready).toBeDefined();
    second.release();
  });

  it('讀取失敗時捨棄部分結果並歸還預算', async () => {
    const ctx = mockCanvas();
    ctx.getImageData.mockImplementation(() => { throw new Error('無法讀取圖像'); });
    const lease = acquirePlayerAtlas(makeAsset());
    expect(await lease.ready).toBeUndefined();
    expect(playerAtlasUsage().reservedBytes).toBe(0);
    lease.release();
  });
});
