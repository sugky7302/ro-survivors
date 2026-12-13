import { describe, expect, it } from 'vitest';
import { FrameClock } from './frame-clock';

describe('合成時間戳', () => {
  it('限制長幀與補步數，倒退的時間戳不倒轉模擬', () => {
    const clock = new FrameClock({ fixedStepMs: 10, maxDeltaMs: 85, maxSteps: 3 });
    expect(clock.advance(100)?.fixedSteps).toBe(0);
    expect(clock.advance(99)?.deltaMs).toBe(0);
    expect(clock.advance(999)).toEqual({ deltaMs: 85, fixedSteps: 3, alpha: 0 });
    expect(clock.elapsedMs).toBe(85);
  });

  it('暫停與背景保留餘數，停止後清除餘數', () => {
    const clock = new FrameClock({ fixedStepMs: 10 });
    clock.advance(0);
    clock.advance(6);
    clock.pause();
    expect(clock.advance(500)).toBeUndefined();
    expect(clock.renderDeltaMs).toBe(0);
    clock.resume();
    expect(clock.advance(800)).toEqual({ deltaMs: 0, fixedSteps: 0, alpha: 0.6 });
    clock.resetBaseline();
    clock.advance(1500);
    expect(clock.advance(1504)?.fixedSteps).toBe(1);
    clock.advance(1509);
    clock.stop();
    expect(clock.advance(2000)?.alpha).toBe(0);
    expect(clock.elapsedMs).toBe(15);
  });

  it('渲染間隔合併略過的幀，模擬仍逐幀消耗時間', () => {
    const clock = new FrameClock({ fixedStepMs: 10 });
    clock.setFpsLimit(50);
    clock.advance(0);
    expect(clock.takeRenderDelta(0)).toBe(0);
    expect(clock.advance(12)?.fixedSteps).toBe(1);
    expect(clock.takeRenderDelta(12)).toBeUndefined();
    expect(clock.advance(24)?.fixedSteps).toBe(1);
    expect(clock.takeRenderDelta(24)).toBe(24);
    expect(clock.advance(40)?.fixedSteps).toBe(2);
    expect(clock.takeRenderDelta(40)).toBe(16);
  });
});
