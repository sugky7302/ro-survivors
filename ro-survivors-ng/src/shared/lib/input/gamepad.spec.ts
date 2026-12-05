import { describe, expect, it } from 'vitest';
import { gamepadCamera, gamepadMove } from './gamepad';

describe('gamepad 對應', () => {
  it('左搖桿死區內回傳零移動', () => {
    expect(gamepadMove([0.1, 0.1])).toEqual({ x: 0, y: 0 });
  });

  it('左搖桿超過死區回傳正規化移動', () => {
    const v = gamepadMove([1, 1]);
    expect(v.x).toBeCloseTo(v.y);
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(1);
  });

  it('右搖桿回傳水平旋轉', () => {
    const intent = gamepadCamera([0, 0, 0.6, 0]);
    expect(intent.rotate).toBeCloseTo(0.5);
    expect(intent.zoom).toBe(0);
  });
});
