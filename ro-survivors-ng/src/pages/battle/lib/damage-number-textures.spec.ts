import { afterEach, describe, expect, it, vi } from 'vitest';
import { DamageNumberTextures } from './damage-number-textures';

describe('傷害數字紋理', () => {
  afterEach(() => vi.restoreAllMocks());

  it('共用畫面上相同數字及顏色，並在最後一個浮字離場後釋放', () => {
    const fillText = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      strokeText: vi.fn(), fillText,
    } as unknown as CanvasRenderingContext2D);
    const textures = new DamageNumberTextures();

    const first = textures.acquire(123.4, '#ffffff')!;
    const second = textures.acquire(123.2, '#ffffff')!;
    const critical = textures.acquire(123.4, '#ffd24a')!;
    const otherAmount = textures.acquire(124, '#ffffff')!;
    expect(second.texture).toBe(first.texture);
    expect(critical.texture).not.toBe(first.texture);
    expect(otherAmount.texture).not.toBe(first.texture);
    expect(fillText.mock.calls).toEqual([['123', 64, 32], ['123', 64, 32], ['124', 64, 32]]);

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
