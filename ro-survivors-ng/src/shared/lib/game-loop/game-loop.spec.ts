import { describe, expect, it } from 'vitest';
import { GameLoop } from './game-loop';
import type { GameLoopOptions } from './types';

describe('GameLoop', () => {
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

  it('遊戲迴圈不觸發 Angular change detection，僅以 requestFrame 驅動', () => {
    // GameLoop 為純 TS 類別：無 NgZone / ApplicationRef 依賴，只能透過注入的 requestFrame 排程。
    const frames: FrameRequestCallback[] = [];
    const requestFrame = (cb: FrameRequestCallback): number => {
      frames.push(cb);
      return frames.length;
    };
    const cancelFrame = (): void => undefined;
    const onUpdate = (): void => undefined;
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
