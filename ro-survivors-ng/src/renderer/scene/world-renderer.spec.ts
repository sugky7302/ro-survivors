import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { WebGLRenderer } from 'three';
import { WorldRenderer } from './world-renderer';

/** 假的 WebGLRenderer。測試環境沒有 WebGL context，所以注入這個替身，不模擬整個 three 模組。 */
class FakeRenderer {
  /** 接受初始化的像素倍率，測試環境不配置繪圖緩衝區。 */
  setPixelRatio(): void {}
  /** 接受預設背景色，測試環境不執行清屏。 */
  setClearColor(): void {}
  setSize = vi.fn();
  render = vi.fn();
  dispose = vi.fn();
}

/** 掛載測試畫布並記錄 context 事件與重載請求。 */
function makeRenderer() {
  const canvas = document.createElement('canvas');
  const onContextLost = vi.fn();
  const onContextRestored = vi.fn();
  const reloadPage = vi.fn();
  const backend = new FakeRenderer();
  const createRenderer = vi.fn(() => backend as unknown as WebGLRenderer);
  const renderer = new WorldRenderer(canvas, {
    onContextLost,
    onContextRestored,
    reloadPage,
    createRenderer,
  });
  document.body.append(canvas);
  return { canvas, onContextLost, onContextRestored, renderer, backend, createRenderer, reloadPage };
}

describe('WorldRenderer WebGL context 遺失復原', () => {
  const key = 'ro-survivors.gl-reload';
  const instances: ReturnType<typeof makeRenderer>[] = [];
  /** 登記本次測試建立的畫布，供結束後統一清理。 */
  const open = () => {
    const instance = makeRenderer();
    instances.push(instance);
    return instance;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(100000);
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    sessionStorage.removeItem(key);
  });

  afterEach(() => {
    for (const { renderer, canvas } of instances.splice(0)) {
      renderer.dispose();
      canvas.remove();
    }
    sessionStorage.removeItem(key);
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('首次及冷卻內再次收到 restored 都恢復繪製，沿用 Three.js renderer', () => {
    const { canvas, onContextLost, onContextRestored, renderer, backend, createRenderer, reloadPage } = open();
    renderer.resize(900, 600);
    for (let i = 0; i < 2; i++) {
      const loss = new Event('webglcontextlost', { cancelable: true });
      canvas.dispatchEvent(loss);
      expect(loss.defaultPrevented).toBe(true);
      renderer.render();
      expect(backend.render).toHaveBeenCalledTimes(i);

      vi.advanceTimersByTime(100);
      canvas.dispatchEvent(new Event('webglcontextrestored'));
      expect(onContextRestored).toHaveBeenCalledTimes(i + 1);
      renderer.render();
      expect(backend.render).toHaveBeenCalledTimes(i + 1);
    }
    expect(onContextLost).toHaveBeenCalledTimes(2);
    expect(backend.setSize).toHaveBeenLastCalledWith(900, 600, false);
    expect(createRenderer).toHaveBeenCalledTimes(1);
    expect(backend.dispose).not.toHaveBeenCalled();
    vi.advanceTimersByTime(3000);
    expect(reloadPage).not.toHaveBeenCalled();
  });

  it('前景遺失 3 秒未復原才重載，30 秒冷卻跨 renderer 生效', () => {
    const first = open();
    first.canvas.dispatchEvent(new Event('webglcontextlost'));
    vi.advanceTimersByTime(2999);
    expect(first.reloadPage).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(first.reloadPage).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem(key)).toBe(String(Date.now()));
    first.renderer.dispose();

    const second = open();
    second.canvas.dispatchEvent(new Event('webglcontextlost'));
    vi.advanceTimersByTime(3000);
    expect(second.reloadPage).not.toHaveBeenCalled();
    second.canvas.dispatchEvent(new Event('webglcontextrestored'));
    vi.advanceTimersByTime(30000);
    second.canvas.dispatchEvent(new Event('webglcontextlost'));
    vi.advanceTimersByTime(3000);
    expect(second.reloadPage).toHaveBeenCalledTimes(1);
  });

  it('背景不重載，回前景後仍持續遺失才開始備援計時', () => {
    const { canvas, reloadPage } = open();
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    canvas.dispatchEvent(new Event('webglcontextlost'));
    vi.advanceTimersByTime(30000);
    expect(reloadPage).not.toHaveBeenCalled();
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(3000);
    expect(reloadPage).toHaveBeenCalledTimes(1);
  });

  it('dispose 後移除監聽器並取消重載', () => {
    const { canvas, onContextLost, onContextRestored, renderer, reloadPage } = open();
    canvas.dispatchEvent(new Event('webglcontextlost'));
    renderer.dispose();
    canvas.dispatchEvent(new Event('webglcontextlost'));
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    vi.advanceTimersByTime(3000);
    expect(onContextLost).toHaveBeenCalledTimes(1);
    expect(onContextRestored).not.toHaveBeenCalled();
    expect(reloadPage).not.toHaveBeenCalled();
  });
});
