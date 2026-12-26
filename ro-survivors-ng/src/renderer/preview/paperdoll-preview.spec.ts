import { expect, it, vi } from 'vitest';
import type { SpriteAsset } from '../resources/sprite.types';
import { drawBattlePortrait, drawCreationPreview, drawEquipmentPreview, drawPetPreview, drawSlotPreview,
  measurePreview, PaperdollPreviewSurface } from './paperdoll-preview';

/** 以兩個水平相鄰的影格追蹤取樣時間和畫布座標。 */
function preview() {
  const canvas = document.createElement('canvas');
  const ctx = { imageSmoothingEnabled: true, clearRect: vi.fn(), drawImage: vi.fn(), ellipse: vi.fn(), beginPath: vi.fn(),
    fill: vi.fn(), setTransform: vi.fn() };
  vi.spyOn(canvas, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  const body: SpriteAsset = {
    image: document.createElement('canvas'),
    data: {
      frames: [[0, 0, 32, 48, 16, 40], [32, 0, 32, 48, 16, 40]],
      actions: { idle: { delay: 120, dirs: [[0]] }, walk: { delay: 100, dirs: [[0, 1]] } },
    },
  };
  return { canvas, ctx, body };
}

it('創角依延遲取樣，選角只在選取時播放動作並維持腳底位置', () => {
  const { canvas, ctx, body } = preview();
  canvas.width = 200;
  canvas.height = 230;
  drawCreationPreview(canvas, { body }, 'walk', 0, 100);
  expect(ctx.drawImage).toHaveBeenLastCalledWith(body.image, 32, 0, 32, 48, 62, 95, 32 * 2.35, 48 * 2.35);
  const sprite = measurePreview({ body });
  drawSlotPreview(canvas, sprite, false, 1);
  expect([canvas.width, canvas.height]).toEqual([90, 105]);
  expect(ctx.drawImage).toHaveBeenLastCalledWith(body.image, 0, 0, 32, 48, 29, 53, 32, 48);
  drawSlotPreview(canvas, sprite, true, 1);
  expect(ctx.drawImage).toHaveBeenLastCalledWith(body.image, 32, 0, 32, 48, 29, 53, 32, 48);
});

it('選角畫布依顯示大小及 DPR 擴充緩衝，腳底邏輯座標維持原值', () => {
  const { canvas, ctx, body } = preview();
  const dpr = vi.spyOn(window, 'devicePixelRatio', 'get').mockReturnValue(2);
  vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ width: 180, height: 210 }));
  const surface = new PaperdollPreviewSurface(canvas, vi.fn());
  drawSlotPreview(canvas, measurePreview({ body }), false, 0, surface);
  expect([canvas.width, canvas.height]).toEqual([360, 420]);
  expect(ctx.setTransform).toHaveBeenLastCalledWith(4, 0, 0, 4, 0, 0);
  expect(ctx.drawImage).toHaveBeenLastCalledWith(body.image, 0, 0, 32, 48, 29, 53, 32, 48);
  surface.dispose();
  dpr.mockRestore();
});

it('裝備預覽保留陰影與備戰姿勢，寵物置中，戰鬥頭像維持正方形', () => {
  const { canvas, ctx, body } = preview();
  const sprite = measurePreview({ body, equipment: { weapon: body, headgear: [] } });
  expect(sprite.action).toBe('ready');
  drawEquipmentPreview(canvas, sprite, 0, 0, true);
  expect(ctx.ellipse).toHaveBeenCalledOnce();
  expect(ctx.drawImage).toHaveBeenCalledTimes(2);
  drawPetPreview(canvas, body, 64);
  expect(ctx.drawImage).toHaveBeenLastCalledWith(body.image, 0, 0, 32, 48, 12, 2, 40, 60);
  expect(drawBattlePortrait(canvas, { body, head: body })).toBe(true);
  expect([canvas.width, canvas.height]).toEqual([96, 96]);
  expect(ctx.imageSmoothingEnabled).toBe(false);
});
