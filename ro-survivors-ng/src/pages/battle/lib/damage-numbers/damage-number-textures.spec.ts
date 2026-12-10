import { afterEach, describe, expect, it, vi } from 'vitest';
import { DamageNumberTextures } from './damage-number-textures';
import { criticalNumberSymbol, paintCriticalNumberSymbol } from './critical-number-glyphs';

describe('傷害數字紋理', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each(['K', 'M', 'B', '.'])('補畫 %s 的筆畫與描邊，尺寸與數字圖集對齊', (symbol) => {
    const rectangles: { color: string; y: number; size: number }[] = [];
    const context = {
      fillStyle: '',
      /** 記錄每一筆筆畫與描邊。 */
      fillRect(_x: number, y: number, size: number) {
        rectangles.push({ color: this.fillStyle, y, size });
      },
    };
    paintCriticalNumberSymbol(context as unknown as CanvasRenderingContext2D,
      criticalNumberSymbol(symbol)!, 0, 0, 2, '#ffe066');
    const strokes = rectangles.filter(({ color }) => color === '#ffe066');
    expect(strokes.length).toBeGreaterThan(0);
    expect(Math.min(...strokes.map(({ y }) => y))).toBe(symbol === '.' ? 16 : 2);
    expect(Math.max(...strokes.map(({ y }) => y))).toBe(18);
    expect(rectangles.slice(0, strokes.length).every(({ color, size }) => color === '#1a1a1a' && size === 6)).toBe(true);
  });

  it('暴擊像素紋理在同階同值時共用，與一般浮字及其他階級獨立', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      strokeText: vi.fn(), fillText: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    const textures = new DamageNumberTextures();
    const normalArt = { variant: '0:atlas', width: 128, height: 64, paint: vi.fn() };
    const art = { variant: '2:atlas', width: 256, height: 96, paint: vi.fn() };
    try {
      const normal = textures.acquire('123', '#ffc052', normalArt)!;
      const secondTier = textures.acquire('123', '#ffc052', art)!;
      expect(textures.acquire('123', '#ffc052', art)?.texture).toBe(secondTier.texture);
      const thirdTier = textures.acquire('123', '#ffc052', { ...art, variant: '3:atlas' })!;
      expect(secondTier.texture).not.toBe(normal.texture);
      expect(secondTier.texture).not.toBe(thirdTier.texture);
      expect(art.paint).toHaveBeenCalledTimes(2);
    } finally {
      textures.dispose();
    }
  });

  it('共用畫面上相同數字及顏色，並在最後一個浮字離場後釋放', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      strokeText: vi.fn(), fillText: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    const textures = new DamageNumberTextures();

    const art = { variant: '0:atlas', width: 128, height: 64, paint: vi.fn() };
    const first = textures.acquire('12.35K', '#ffffff', art)!;
    const second = textures.acquire('12.35K', '#ffffff', art)!;
    const critical = textures.acquire('12.35K', '#ffd24a', art)!;
    const otherAmount = textures.acquire('12345', '#ffffff', art)!;
    const fallback = textures.acquire('12.35K', '#ffffff', { ...art, variant: '0:text' })!;
    expect(second.texture).toBe(first.texture);
    expect(critical.texture).not.toBe(first.texture);
    expect(otherAmount.texture).not.toBe(first.texture);
    expect(fallback.texture).not.toBe(first.texture);
    expect(art.paint).toHaveBeenCalledTimes(4);

    const firstDisposed = vi.fn();
    first.texture.addEventListener('dispose', firstDisposed);
    textures.release(first.key);
    expect(firstDisposed).not.toHaveBeenCalled();
    textures.release(second.key);
    expect(firstDisposed).toHaveBeenCalledOnce();

    const criticalDisposed = vi.fn();
    critical.texture.addEventListener('dispose', criticalDisposed);
    const otherDisposed = vi.fn();
    otherAmount.texture.addEventListener('dispose', otherDisposed);
    textures.dispose();
    textures.dispose();
    expect(firstDisposed).toHaveBeenCalledOnce();
    expect(criticalDisposed).toHaveBeenCalledOnce();
    expect(otherDisposed).toHaveBeenCalledOnce();
  });
});
