import { describe, expect, it } from 'vitest';
import { gamepadCamera, gamepadMove, stickAxis } from './gamepad';

describe('gamepad 對應', () => {
  it('左搖桿死區內回傳零移動', () => {
    expect(gamepadMove([0.1, 0.1])).toEqual({ x: 0, y: 0 });
  });

  it('左搖桿超過死區回傳正規化移動', () => {
    const v = gamepadMove([1, 1]);
    expect(v.x).toBeCloseTo(v.y);
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(1);
  });

  it('右搖桿死區內歸零（原作 C2：不重新縮放）', () => {
    expect(stickAxis(0.19)).toBe(0);
    expect(stickAxis(0.6)).toBe(0.6);
  });

  it('右搖桿水平回傳連續旋轉軸，方向照原作 -look.x', () => {
    const intent = gamepadCamera([0, 0, 0.6, 0]);
    expect(intent.rotateAxis).toBeCloseTo(-0.6);
    expect(intent.rotateDelta).toBe(0);
    expect(intent.zoomLog).toBe(0);
    expect(intent.zoomAxis).toBeCloseTo(0);
  });

  it('右搖桿上下回傳連續縮放軸（原作 -look.y）', () => {
    expect(gamepadCamera([0, 0, 0, -0.5]).zoomAxis).toBeCloseTo(0.5);
    expect(gamepadCamera([0, 0, 0, 0.5]).zoomAxis).toBeCloseTo(-0.5);
  });

  it('LB/RB 為連續旋轉（LB=+1、RB=-1）', () => {
    /** 提供手把按鈕的按壓狀態，忽略裝置無關欄位。 */
    const btn = (pressed: boolean) => ({ pressed });
    const none = [false, false, false, false];
    const lb = gamepadCamera([0, 0, 0, 0], [...none.map(btn), btn(true), btn(false)]);
    expect(lb.rotateAxis).toBe(1);
    const rb = gamepadCamera([0, 0, 0, 0], [...none.map(btn), btn(false), btn(true)]);
    expect(rb.rotateAxis).toBe(-1);
  });
});
