import { describe, expect, it, vi } from 'vitest';

// 以假 WebGLRenderer 取代 three，避免測試環境缺少 WebGL context。
vi.mock('three', () => {
  class WebGLRenderer {
    setPixelRatio(): void {}
    setClearColor(): void {}
    setSize(): void {}
    render(): void {}
    dispose(): void {}
  }
  class Scene {}
  class PerspectiveCamera {
    readonly position = { set: (): void => undefined };
    aspect = 1;
    updateProjectionMatrix(): void {}
    lookAt(): void {}
  }
  return { WebGLRenderer, Scene, PerspectiveCamera };
});

import { WorldRenderer } from './world-renderer';

function makeRenderer(options: ConstructorParameters<typeof WorldRenderer>[1] = {}) {
  const canvas = document.createElement('canvas');
  const onContextLost = vi.fn();
  const onContextRestored = vi.fn();
  const renderer = new WorldRenderer(canvas, { recoverCooldownMs: 30000, onContextLost, onContextRestored, ...options });
  return { canvas, onContextLost, onContextRestored, renderer };
}

describe('WorldRenderer WebGL context 遺失復原', () => {
  it('強制觸發 WebGL context 遺失後，restored 事件自動復原且冷卻內不重複重建', () => {
    const { canvas, onContextLost, onContextRestored, renderer } = makeRenderer();
    const now = vi.spyOn(performance, 'now').mockReturnValue(50000);

    canvas.dispatchEvent(new Event('webglcontextlost'));
    expect(onContextLost).toHaveBeenCalledTimes(1);
    // 遺失期間 render 為 no-op，不拋錯。
    expect(() => renderer.render()).not.toThrow();

    canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(onContextRestored).toHaveBeenCalledTimes(1);

    // 冷卻內再次遺失／復原：不會重複重建。
    now.mockReturnValue(50000 + 10000);
    canvas.dispatchEvent(new Event('webglcontextlost'));
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(onContextLost).toHaveBeenCalledTimes(2);
    expect(onContextRestored).toHaveBeenCalledTimes(1);

    renderer.dispose();
    now.mockRestore();
  });

  it('dispose 後移除監聽器，不再回應 context 事件', () => {
    const { canvas, onContextLost, onContextRestored, renderer } = makeRenderer();
    renderer.dispose();
    canvas.dispatchEvent(new Event('webglcontextlost'));
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(onContextLost).not.toHaveBeenCalled();
    expect(onContextRestored).not.toHaveBeenCalled();
  });
});
