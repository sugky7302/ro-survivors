import { describe, expect, it, vi, afterEach } from 'vitest';
import { InputRouter } from './input-router';

/** 依測試指定的軸與按鈕模擬標準手把。 */
function fakePad(over: Partial<{ axes: number[]; buttons: { pressed: boolean }[]; mapping: string }> = {}) {
  return { axes: [0, 0, 0, 0], buttons: [] as { pressed: boolean }[], connected: true, mapping: 'standard', ...over };
}

describe('InputRouter gamepad 開關', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('setGamepadEnabled(false) 後 gamepad 不再產生意圖', () => {
    vi.stubGlobal('navigator', { getGamepads: () => [fakePad({ axes: [1, 0, 0, 0] }) as never] });
    const router = new InputRouter(window, { gamepadEnabled: true });
    const on = router.readIntent();
    expect(on.move.x).not.toBe(0);

    router.setGamepadEnabled(false);
    const off = router.readIntent();
    expect(off.move.x).toBe(0);
    expect(off.camera.rotateAxis).toBe(0);
    expect(off.camera.zoomAxis).toBe(0);
  });

  it('非標準對應的 HID 裝置不產生移動，避免靜止軸值讓角色自己走', () => {
    vi.stubGlobal('navigator', { getGamepads: () => [fakePad({ axes: [-1, 1, 0, 0], mapping: '' }) as never] });
    const router = new InputRouter(window, { gamepadEnabled: true });
    expect(router.readIntent().move).toEqual({ x: 0, y: 0 });
  });

  it('右搖桿上下產生連續縮放軸，LB/RB 產生旋轉軸', () => {
    const pad = fakePad({
      axes: [0, 0, 0, -0.5],
      buttons: [false, false, false, false, false, false].map((p) => ({ pressed: p })),
    });
    vi.stubGlobal('navigator', { getGamepads: () => [pad as never] });
    const router = new InputRouter(window, { gamepadEnabled: true });
    expect(router.readIntent().camera.zoomAxis).toBeCloseTo(0.5);
  });

  it('LB/RB 旋轉方向照原作', () => {
    /** 提供肩鍵狀態供核對旋轉方向。 */
    const btn = (pressed: boolean) => ({ pressed });
    const lbPad = fakePad({ buttons: [false, false, false, false, true, false].map(btn) });
    vi.stubGlobal('navigator', { getGamepads: () => [lbPad as never] });
    const router = new InputRouter(window, { gamepadEnabled: true });
    expect(router.readIntent().camera.rotateAxis).toBe(1);
    const rbPad = fakePad({ buttons: [false, false, false, false, false, true].map(btn) });
    vi.stubGlobal('navigator', { getGamepads: () => [rbPad as never] });
    expect(router.readIntent().camera.rotateAxis).toBe(-1);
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

describe('InputRouter 觸控', () => {
  /** 以指定指標識別碼模擬同一觸點的連續事件。 */
  const touch = (type: string, id: number, x: number, y: number) =>
    new PointerEvent(type, { pointerType: 'touch', pointerId: id, clientX: x, clientY: y, bubbles: true });

  it('單指拖曳產生移動（半徑 56）', () => {
    const el = document.createElement('canvas');
    const router = new InputRouter(el);
    router.attach();
    el.dispatchEvent(touch('pointerdown', 1, 100, 100));
    el.dispatchEvent(touch('pointermove', 1, 156, 100));
    const intent = router.readIntent();
    expect(intent.move.x).toBeCloseTo(1);
    expect(intent.move.y).toBeCloseTo(0);
    router.detach();
  });

  it('滑鼠左鍵不啟動搖桿', () => {
    const el = document.createElement('canvas');
    const router = new InputRouter(el);
    router.attach();
    el.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', button: 0, pointerId: 1, clientX: 100, clientY: 100, bubbles: true }));
    el.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', button: 0, pointerId: 1, clientX: 200, clientY: 100, bubbles: true }));
    const intent = router.readIntent();
    expect(intent.move.x).toBe(0);
    expect(router.joystickVisible).toBe(false);
    router.detach();
  });

  it('輕點（不拖曳且 < 250ms）產生 tap 意圖', () => {
    const el = document.createElement('canvas');
    const router = new InputRouter(el);
    router.attach();
    el.dispatchEvent(touch('pointerdown', 1, 120, 80));
    el.dispatchEvent(touch('pointerup', 1, 120, 80));
    expect(router.readIntent().tap).toEqual({ x: 120, y: 80 });
    expect(router.readIntent().tap).toBeNull();
    router.detach();
  });

  it('拖曳超過 12px 不視為輕點，且立即顯示搖桿', () => {
    const el = document.createElement('canvas');
    const router = new InputRouter(el);
    router.attach();
    el.dispatchEvent(touch('pointerdown', 1, 100, 100));
    el.dispatchEvent(touch('pointermove', 1, 130, 100));
    expect(router.joystickVisible).toBe(true);
    el.dispatchEvent(touch('pointerup', 1, 130, 100));
    expect(router.readIntent().tap).toBeNull();
    router.detach();
  });

  it('按住不動 0.25s 顯示搖桿', () => {
    vi.useFakeTimers();
    try {
      const el = document.createElement('canvas');
      const router = new InputRouter(el);
      router.attach();
      el.dispatchEvent(touch('pointerdown', 1, 100, 100));
      expect(router.joystickVisible).toBe(false);
      vi.advanceTimersByTime(250);
      expect(router.joystickVisible).toBe(true);
      router.detach();
    } finally {
      vi.useRealTimers();
    }
  });

  it('雙指縮放與旋轉', () => {
    const el = document.createElement('canvas');
    const router = new InputRouter(el);
    router.attach();
    el.dispatchEvent(touch('pointerdown', 1, 0, 0));
    el.dispatchEvent(touch('pointerdown', 2, 100, 0));
    el.dispatchEvent(touch('pointermove', 1, 0, 0));
    el.dispatchEvent(touch('pointermove', 2, 200, 0));
    const intent = router.readIntent();
    expect(intent.camera.zoomLog).toBeCloseTo(Math.log(2));
    expect(intent.camera.rotateDelta).toBeCloseTo(0);
    router.detach();
  });

  it('滾輪與右鍵拖曳只觸發一次', () => {
    const el = document.createElement('canvas');
    const router = new InputRouter(el);
    router.attach();
    el.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true }));
    expect(router.readIntent().camera.zoomLog).toBeCloseTo(0.1);
    expect(router.readIntent().camera.zoomLog).toBe(0);
    el.dispatchEvent(new PointerEvent('pointerdown', { button: 2, clientX: 100, bubbles: true }));
    el.dispatchEvent(new PointerEvent('pointermove', { button: 2, clientX: 120, bubbles: true }));
    expect(router.readIntent().camera.rotateDelta).toBeCloseTo(-0.1);
    expect(router.readIntent().camera.rotateDelta).toBe(0);
    router.detach();
  });
});

it('聊天面板中的按鍵不會觸發動作，聚焦時也能放開先前按住的鍵', () => {
  const router = new InputRouter(window, { gamepadEnabled: false });
  const panel = document.createElement('section');
  const field = document.createElement('input');
  panel.setAttribute('data-chat-panel', '');
  panel.append(field);
  document.body.append(panel);
  router.attach();
  try {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    expect(router.readIntent().move.y).not.toBe(0);
    router.clearKeyboard();
    for (const code of ['KeyW', 'Escape', 'Enter']) {
      field.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
    }
    expect(router.readIntent()).toMatchObject({ move: { x: 0, y: 0 }, pause: false, confirm: false });
  } finally {
    panel.remove();
    router.detach();
  }
});

describe('InputRouter Esc', () => {
  it('保留原生對話框或已使用的 Esc，只將獨立按鍵排入暫停', () => {
    const router = new InputRouter(window);
    const dialog = document.createElement('dialog');
    document.body.append(dialog);
    router.attach();
    try {
      dialog.open = true;
      const modalEscape = new KeyboardEvent('keydown', {
        key: 'Escape', code: 'Escape', bubbles: true, cancelable: true,
      });
      dialog.dispatchEvent(modalEscape);
      expect(modalEscape.defaultPrevented).toBe(false);
      expect(router.readIntent().pause).toBe(false);
      dialog.open = false;

      const consumed = new KeyboardEvent('keydown', { code: 'Escape', cancelable: true });
      consumed.preventDefault();
      window.dispatchEvent(consumed);
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', repeat: true }));
      expect(router.readIntent().pause).toBe(false);

      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
      expect(router.readIntent().pause).toBe(true);
      expect(router.readIntent().pause).toBe(false);
    } finally {
      router.detach();
      dialog.remove();
    }
  });
});

it('滑鼠與觸控使用相同畫布座標，放開或取消指標後不再取點', () => {
  const canvas = document.createElement('canvas');
  vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 20, 640, 360));
  const onPoint = vi.fn();
  const input = new InputRouter(canvas, { onPoint });
  input.attach();
  try {
    const mouse = { pointerType: 'mouse', button: 0, clientX: 40, clientY: 60 };
    canvas.dispatchEvent(new PointerEvent('pointerdown', mouse));
    expect(onPoint).toHaveBeenCalledExactlyOnceWith(30, 40);
    input.applyPointer(null, 0.01);
    canvas.dispatchEvent(new PointerEvent('pointermove', { ...mouse, clientX: 60, buttons: 1 }));
    input.applyPointer(null, 0.1);
    expect(onPoint).toHaveBeenCalledTimes(2);
    input.applyPointer(null, 0.03);
    expect(onPoint).toHaveBeenLastCalledWith(50, 40);
    window.dispatchEvent(new PointerEvent('pointerup', mouse));
    input.applyPointer(null, 1);
    expect(onPoint).toHaveBeenCalledTimes(3);
    for (const end of ['pointercancel', 'pointerup']) {
      const touch = { ...mouse, pointerType: 'touch', pointerId: 3 };
      canvas.dispatchEvent(new PointerEvent('pointerdown', touch));
      canvas.dispatchEvent(new PointerEvent(end, touch));
      input.applyPointer(input.readIntent().tap, 0.01);
    }
    expect(onPoint).toHaveBeenCalledTimes(4);
    expect(onPoint).toHaveBeenLastCalledWith(30, 40);
  } finally {
    input.detach();
    vi.restoreAllMocks();
  }
});

it('選單接管時清空鍵盤、滾輪與滑鼠，手把等到重新掛載才恢復', () => {
  vi.stubGlobal('navigator', { getGamepads: () => [fakePad({ axes: [1, 0, 0, 0] })] });
  const canvas = document.createElement('canvas');
  const onPoint = vi.fn();
  const input = new InputRouter(canvas, { onPoint });
  input.attach();
  try {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
    canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: 30 }));
    canvas.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', button: 0 }));
    input.detach();
    expect(input.readIntent().move.x).toBe(0);
    input.attach();
    input.applyPointer(null, 1);
    expect(onPoint).toHaveBeenCalledTimes(1);
    const intent = input.readIntent();
    expect(intent.pause).toBe(false);
    expect(intent.camera.zoomLog).toBe(0);
    expect(intent.move.x).not.toBe(0);
  } finally {
    input.detach();
    vi.unstubAllGlobals();
  }
});

describe('InputRouter 失焦清除按鍵', () => {
  it('按住方向鍵時視窗失焦，不會卡住移動', () => {
    const router = new InputRouter(window, { gamepadEnabled: false });
    router.attach();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyS' }));
    expect(router.readIntent().move).not.toEqual({ x: 0, y: 0 });
    window.dispatchEvent(new Event('blur'));
    expect(router.readIntent().move).toEqual({ x: 0, y: 0 });
    router.detach();
  });
});

it('在視窗外放開左鍵收不到 pointerup，回到畫布時沒按著就停止跟隨', () => {
  const canvas = document.createElement('canvas');
  vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 640, 360));
  const onPoint = vi.fn();
  const input = new InputRouter(canvas, { onPoint });
  input.attach();
  try {
    const mouse = { pointerType: 'mouse', button: 0, clientX: 40, clientY: 60 };
    canvas.dispatchEvent(new PointerEvent('pointerdown', mouse));
    canvas.dispatchEvent(new PointerEvent('pointermove', { ...mouse, buttons: 0 }));
    onPoint.mockClear();
    input.applyPointer(null, 1);
    expect(onPoint).not.toHaveBeenCalled();
  } finally {
    input.detach();
    vi.restoreAllMocks();
  }
});
