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
    expect(off.camera.rotateAxis).toBe(0);
  });
});

describe('InputRouter 滾輪與右鍵拖曳', () => {
  it('滾輪 deltaY 換算成 log 倍率', () => {
    const el = document.createElement('canvas');
    const router = new InputRouter(el);
    router.attach();
    el.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true }));
    const intent = router.readIntent();
    expect(intent.camera.zoomLog).toBeCloseTo(0.1, 5);
    router.detach();
  });

  it('右鍵拖曳產生 -dx*0.005 旋轉量', () => {
    const el = document.createElement('canvas');
    const router = new InputRouter(el);
    router.attach();
    el.dispatchEvent(new PointerEvent('pointerdown', { button: 2, clientX: 100, bubbles: true }));
    el.dispatchEvent(new PointerEvent('pointermove', { button: 2, clientX: 120, bubbles: true }));
    const intent = router.readIntent();
    expect(intent.camera.rotateDelta).toBeCloseTo(-20 * 0.005, 5);
    router.detach();
  });
});

describe('InputRouter Q/E 旋轉軸', () => {
  it('照原作 s=(q-e)：按 Q 為 +1，按 E 為 -1', () => {
    const router = new InputRouter(window);
    router.attach();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ' }));
    expect(router.readIntent().camera.rotateAxis).toBe(1);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyQ' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }));
    expect(router.readIntent().camera.rotateAxis).toBe(-1);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' }));
    router.detach();
  });
});
