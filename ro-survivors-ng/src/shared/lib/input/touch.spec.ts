import { describe, expect, it } from 'vitest';
import { TOUCH, touchJoystickIntent, touchPinchIntent } from './touch';

describe('touch 規則', () => {
  it('搖桿半徑 56、死區 0.18（原作 nh=56、r<.18 歸零）', () => {
    expect(TOUCH.joystickRadius).toBe(56);
    expect(TOUCH.joystickDeadzone).toBe(0.18);
    // 死區內（10px < 56*0.18=10.08）歸零
    expect(touchJoystickIntent({ x: 0, y: 0 }, { x: 10, y: 0 })).toEqual({ x: 0, y: 0 });
    // 超出死區：方向 × r
    const v = touchJoystickIntent({ x: 0, y: 0 }, { x: 28, y: 0 });
    expect(v.x).toBeCloseTo(28 / 56);
    expect(v.y).toBeCloseTo(0);
    // 超出半徑：夾到單位圓
    const full = touchJoystickIntent({ x: 0, y: 0 }, { x: 100, y: 0 });
    expect(full.x).toBeCloseTo(1);
  });

  it('雙指縮放為 log(距離比)、旋轉為角度差', () => {
    const intent = touchPinchIntent(
      { x: 0, y: 0 }, { x: 100, y: 0 },
      { x: 0, y: 0 }, { x: 200, y: 0 },
    );
    expect(intent.zoomLog).toBeCloseTo(Math.log(2));
    expect(intent.rotateDelta).toBeCloseTo(0);
  });
});
