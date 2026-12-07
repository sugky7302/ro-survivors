import { describe, expect, it, vi, afterEach } from 'vitest';
import { InputRouter } from './input-router';

function fakePad(): { axes: number[]; buttons: unknown[] } {
  return { axes: [1, 0], buttons: [] };
}

describe('InputRouter gamepad 開關', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('setGamepadEnabled(false) 後 gamepad 不再產生意圖', () => {
    vi.stubGlobal('navigator', { getGamepads: () => [fakePad() as never] });
    const router = new InputRouter(window, { gamepadEnabled: true });
    const on = router.readIntent();
    expect(on.move.x).not.toBe(0);

    router.setGamepadEnabled(false);
    const off = router.readIntent();
    expect(off.move.x).toBe(0);
    expect(off.camera.rotate).toBe(0);
  });
});
