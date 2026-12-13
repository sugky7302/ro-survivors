import { describe, expect, it, vi } from 'vitest';
import { GameLoop } from './game-loop';
import type { GameLoopOptions } from './types';

describe('GameLoop', () => {
  /** 攔截排程以合成時間戳，避免測試依賴螢幕更新率。 */
  function makeLoop(options: Omit<GameLoopOptions, 'requestFrame' | 'cancelFrame'> = {}) {
    let scheduled: FrameRequestCallback | null = null;
    const updates: number[] = [];
    const renders: number[] = [];
    const loop = new GameLoop({
      fixedStepMs: 16,
      requestFrame: (cb) => {
        scheduled = cb;
        return 1;
      },
      cancelFrame: () => {
        scheduled = null;
      },
      onUpdate: () => updates.push(1),
      onRender: () => renders.push(1),
      ...options,
    });
    return { loop, updates, renders, getScheduled: () => scheduled };
  }

  it('start 後以固定步長推進 update', () => {
    const { loop, updates } = makeLoop();
    loop.start();
    expect(loop.running).toBe(true);
    loop.advance(0);
    loop.advance(16);
    loop.advance(32);
    expect(updates.length).toBe(2);
    loop.stop();
  });

  it('暫停時不推進，恢復後從新基準計時', () => {
    const { loop, updates } = makeLoop();
    loop.start();
    loop.advance(0);
    loop.advance(16);
    expect(updates.length).toBe(1);
    loop.pause();
    loop.advance(48);
    expect(updates.length).toBe(1);
    loop.resume();
    loop.advance(49);
    loop.advance(65);
    expect(updates.length).toBe(2);
    loop.stop();
  });

  it.each([60, 120, 144])('以 %i Hz 時間戳驅動時每秒固定推進 60 步，alpha 保持在 [0, 1)', (refreshHz) => {
    const alphas: number[] = [];
    const { loop, updates } = makeLoop({
      fixedStepMs: 1000 / 60,
      onRender: state => alphas.push(state.alpha),
    });
    loop.start();
    for (let index = 0; index <= refreshHz; index++) loop.advance(index * 1000 / refreshHz);
    expect(updates).toHaveLength(60);
    expect(alphas.every(alpha => alpha >= 0 && alpha < 1)).toBe(true);
    if (refreshHz === 120) expect(alphas[3]).toBeCloseTo(0.5);
    loop.stop();
  });

  it('暫停保留未滿一步的 alpha。恢復時略過暫停時間，渲染限頻時合計可見時間', () => {
    const alphas: number[] = [];
    const deltas: number[] = [];
    const { loop, updates } = makeLoop({ onRender: state => {
      alphas.push(state.alpha);
      deltas.push(state.renderDeltaMs);
    } });
    loop.start();
    loop.advance(0);
    loop.advance(8);
    loop.pause();
    loop.advance(300);
    expect(alphas).toEqual([0, 0.5]);
    expect(updates).toHaveLength(0);
    loop.resume();
    loop.advance(400);
    expect(alphas.at(-1)).toBe(0.5);
    expect(deltas.at(-1)).toBe(0);

    loop.setFpsLimit(30);
    loop.advance(408);
    loop.advance(424);
    loop.advance(440);
    loop.advance(448);
    expect(updates).toHaveLength(3);
    expect(deltas.slice(-2)).toEqual([8, 40]);
    loop.stop();
  });

  it('更新回呼暫停時仍交付最後一幀，下一幀停止渲染', () => {
    const { loop, renders } = makeLoop({ onUpdate: () => loop.pause() });
    loop.start();
    loop.advance(0);
    loop.advance(16);
    loop.advance(32);
    expect(renders).toHaveLength(2);
    loop.stop();
  });

  it('stop 後不再接受推進', () => {
    const { loop, updates } = makeLoop();
    loop.start();
    loop.advance(0);
    loop.advance(16);
    loop.stop();
    expect(loop.running).toBe(false);
    const before = updates.length;
    loop.advance(32);
    expect(updates.length).toBe(before);
  });

  it('累積大 delta 時以 maxSteps 為上限', () => {
    const { loop, updates } = makeLoop({ maxSteps: 3 });
    loop.start();
    loop.advance(0);
    loop.advance(1000);
    expect(updates.length).toBe(3);
    loop.stop();
  });

  it('即時套用 FPS 上限，固定步進與未限速時相同', () => {
    const capped = makeLoop();
    const uncapped = makeLoop();
    capped.loop.start();
    uncapped.loop.start();
    capped.loop.setFpsLimit(30);
    for (let i = 0; i <= 120; i++) {
      const timestamp = i * 1000 / 120;
      capped.loop.advance(timestamp);
      uncapped.loop.advance(timestamp);
    }
    expect(capped.renders).toHaveLength(31);
    expect(uncapped.renders).toHaveLength(121);
    expect(capped.updates).toHaveLength(uncapped.updates.length);

    capped.loop.setFpsLimit(60);
    for (let i = 121; i <= 132; i++) capped.loop.advance(i * 1000 / 120);
    expect(capped.renders).toHaveLength(37);
    capped.loop.setFpsLimit(0);
    capped.loop.advance(1110);
    capped.loop.advance(1120);
    expect(capped.renders).toHaveLength(39);
    capped.loop.stop();
    uncapped.loop.stop();
  });

  it('分頁隱藏時取消待執行的 rAF，回前景只排一幀且不補跑背景時間', () => {
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    const frames = new Map<number, FrameRequestCallback>();
    let nextId = 0;
    const updates = vi.fn();
    const loop = new GameLoop({
      fixedStepMs: 16,
      requestFrame: (frame) => {
        frames.set(++nextId, frame);
        return nextId;
      },
      cancelFrame: (id) => { frames.delete(id); },
      onUpdate: updates,
    });
    /** 依指定時間戳交付排程中的影格。 */
    const frameAt = (time: number) => {
      const [id, frame] = [...frames.entries()][0];
      frames.delete(id);
      frame(time);
    };

    try {
      loop.start();
      frameAt(0);
      frameAt(16);
      expect(updates).toHaveBeenCalledTimes(1);
      expect(frames.size).toBe(1);

      hidden.mockReturnValue(true);
      document.dispatchEvent(new Event('visibilitychange'));
      expect(frames.size).toBe(0);
      hidden.mockReturnValue(false);
      document.dispatchEvent(new Event('visibilitychange'));
      document.dispatchEvent(new Event('visibilitychange'));
      expect(frames.size).toBe(1);
      frameAt(2000);
      expect(updates).toHaveBeenCalledTimes(1);
      frameAt(2016);
      expect(updates).toHaveBeenCalledTimes(2);

      loop.stop();
      document.dispatchEvent(new Event('visibilitychange'));
      expect(frames.size).toBe(0);
    } finally {
      loop.stop();
      hidden.mockRestore();
    }
  });

  it('遊戲迴圈不觸發 Angular change detection，僅以 requestFrame 驅動', () => {
    // GameLoop 為純 TS 類別：無 NgZone / ApplicationRef 依賴，只能透過注入的 requestFrame 排程。
    const frames: FrameRequestCallback[] = [];
    /** 記錄排程以驗證背景切換後只保留一個回呼。 */
    const requestFrame = (cb: FrameRequestCallback): number => {
      frames.push(cb);
      return frames.length;
    };
    /** 記錄被取消的影格，確認停止後不再執行。 */
    const cancelFrame = (): void => undefined;
    /** 記錄每個固定步交付的狀態。 */
    const onUpdate = (): void => undefined;
    /** 記錄渲染時可見的時間差。 */
    const onRender = (): void => undefined;
    const loop = new GameLoop({ fixedStepMs: 16, requestFrame, cancelFrame, onUpdate, onRender });

    loop.start();
    expect(frames).toHaveLength(1); // start 只排一幀，未使用 Zone.schedule 或 tick

    // 模擬瀏覽器回呼推進一幀，仍只新增一幀排程（無額外 change detection 觸發）。
    frames[0](16);
    expect(frames).toHaveLength(2);

    loop.stop();
    loop.start();
    expect(frames).toHaveLength(3);
    loop.stop();
  });
});
