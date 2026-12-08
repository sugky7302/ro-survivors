import { gamepadCamera, gamepadMove } from './gamepad';
import { gamepadMenuNav } from './grid-navigation';
import { keyAction } from './keyboard';
import { keyboardMove } from './math';
import { TOUCH, touchJoystickIntent, touchPinchIntent, type TouchPoint } from './touch';
import type { InputIntent, InputSourceOptions } from './types';

/**
 * 聚合鍵盤、滑鼠滾輪、觸控與手把的輸入路由器。
 * 純 TypeScript，不依賴 Angular。
 */
export class InputRouter {
  private readonly pressed = new Set<string>();
  private readonly pointers = new Map<number, TouchPoint>();
  private joyId: number | null = null;
  private joyOrigin: TouchPoint = { x: 0, y: 0 };
  private joyPoint: TouchPoint = { x: 0, y: 0 };
  private pinchPrev: [TouchPoint, TouchPoint] | null = null;
  private zoomAccum = 0;
  private rotateAccum = 0;
  private dragX: number | null = null;
  private tapQueued: { x: number; y: number } | null = null;
  private joyStartX = 0;
  private joyStartY = 0;
  private joyStartTime = 0;
  private joyDragged = false;
  private joystickShown = false;
  private showTimer: ReturnType<typeof setTimeout> | null = null;
  private pauseQueued = false;
  private muteQueued = false;
  private confirmQueued = false;
  private gamepadEnabled: boolean;
  private readonly cleanups: Array<() => void> = [];
  private attached = false;

  constructor(
    private readonly target: HTMLElement | Window,
    options: InputSourceOptions = {},
  ) {
    this.gamepadEnabled = options.gamepadEnabled ?? true;
  }

  setGamepadEnabled(enabled: boolean): void {
    this.gamepadEnabled = enabled;
  }

  /** 放開遊戲按鍵。聊天獲得鍵盤焦點時丟棄尚未處理的按鍵。 */
  clearKeyboard(): void {
    this.pressed.clear();
    this.pauseQueued = this.muteQueued = this.confirmQueued = false;
  }

  /** 開始收集遊戲輸入。重複呼叫時沿用已註冊的監聽。 */
  attach(): void {
    if (this.attached) return;
    this.attached = true;

    const win = this.target instanceof Window ? this.target : window;
    const keydown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.isComposing || (event.target instanceof Element && event.target.closest('[data-chat-panel]'))) return;
      const action = keyAction(event.code);
      if (action === 'pause') {
        if (event.repeat) {
          event.preventDefault();
          return;
        }
        // 原生對話框開啟時，由瀏覽器把 Esc 轉成最上層對話框的 cancel。
        if (win.document.querySelector('dialog[open]')) return;
        this.pauseQueued = true;
      } else if (action === 'mute') this.muteQueued = true;
      else if (action === 'confirm') this.confirmQueued = true;
      else if (action) this.pressed.add(event.code);
      if (action) event.preventDefault();
    };
    const keyup = (event: KeyboardEvent): void => {
      this.pressed.delete(event.code);
    };
    win.addEventListener('keydown', keydown);
    win.addEventListener('keyup', keyup);
    this.cleanups.push(() => {
      win.removeEventListener('keydown', keydown);
      win.removeEventListener('keyup', keyup);
    });

    if (this.target instanceof HTMLElement) {
      const el = this.target;
      const wheel = (event: WheelEvent): void => {
        this.zoomAccum -= event.deltaY * 0.001;
        event.preventDefault();
      };
      el.addEventListener('wheel', wheel, { passive: false });
      this.cleanups.push(() => el.removeEventListener('wheel', wheel));

      const down = (event: PointerEvent): void => {
        if (event.button === 2) {
          this.dragX = event.clientX;
          return;
        }
        // 原作只綁 touchstart：滑鼠／筆的左鍵不啟動搖桿。
        if (event.pointerType !== 'touch') return;
        this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        this.recomputeTouchState();
      };
      const move = (event: PointerEvent): void => {
        if (this.dragX !== null) {
          this.rotateAccum -= (event.clientX - this.dragX) * 0.005;
          this.dragX = event.clientX;
          return;
        }
        if (!this.pointers.has(event.pointerId)) return;
        this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        this.recomputeTouchState();
      };
      const up = (event: PointerEvent): void => {
        if (event.button === 2) {
          this.dragX = null;
          return;
        }
        if (!this.pointers.has(event.pointerId)) return;
        const wasJoystick = event.pointerId === this.joyId;
        this.pointers.delete(event.pointerId);
        if (wasJoystick && !this.joyDragged && performance.now() - this.joyStartTime < TOUCH.tapMaxMs) {
          this.tapQueued = { x: this.joyStartX, y: this.joyStartY };
        }
        this.recomputeTouchState();
      };
      const contextmenu = (event: MouseEvent): void => event.preventDefault();
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('contextmenu', contextmenu);
      this.cleanups.push(() => {
        el.removeEventListener('pointerdown', down);
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', up);
        el.removeEventListener('pointercancel', up);
        el.removeEventListener('contextmenu', contextmenu);
      });
    }
  }

  detach(): void {
    for (const cleanup of this.cleanups) cleanup();
    this.cleanups.length = 0;
    this.attached = false;
    this.pressed.clear();
    this.pointers.clear();
    this.releaseJoystick();
    this.pinchPrev = null;
    this.dragX = null;
    this.tapQueued = null;
  }

  /** 讀取並清除一次性意圖與每幀增量。預期每幀呼叫一次。 */
  readIntent(): InputIntent {
    let move = this.keyboardMoveIntent();
    const joy = this.joystickIntent();
    if (joy.x !== 0 || joy.y !== 0) move = joy;

    let rotateAxis = this.keyboardRotate();
    const rotateDelta = this.rotateAccum;
    const zoomLog = this.zoomAccum;
    let zoomAxis = 0;

    let menuNav = { x: 0, y: 0, confirm: false, back: false };
    if (this.gamepadEnabled) {
      const pad = this.firstGamepad();
      if (pad) {
        const padMove = gamepadMove(pad.axes);
        if (padMove.x !== 0 || padMove.y !== 0) move = padMove;
        const padCam = gamepadCamera(pad.axes, pad.buttons);
        rotateAxis += padCam.rotateAxis;
        zoomAxis += padCam.zoomAxis;
        menuNav = gamepadMenuNav(pad.buttons);
      }
    }

    const intent: InputIntent = {
      move,
      camera: { rotateAxis, rotateDelta, zoomLog, zoomAxis },
      tap: this.tapQueued,
      pause: this.pauseQueued,
      mute: this.muteQueued,
      confirm: this.confirmQueued,
      menuNav,
    };

    this.zoomAccum = 0;
    this.rotateAccum = 0;
    this.tapQueued = null;
    this.pauseQueued = false;
    this.muteQueued = false;
    this.confirmQueued = false;
    return intent;
  }

  private keyboardMoveIntent() {
    return keyboardMove({
      up: this.isHeld('moveUp'),
      down: this.isHeld('moveDown'),
      left: this.isHeld('moveLeft'),
      right: this.isHeld('moveRight'),
    });
  }

  private keyboardRotate(): number {
    // 原作 s=(q-e)-look.x：Q（rotateLeft）為正。
    return (this.isHeld('rotateLeft') ? 1 : 0) - (this.isHeld('rotateRight') ? 1 : 0);
  }

  private isHeld(action: ReturnType<typeof keyAction>): boolean {
    return [...this.pressed].some((code) => keyAction(code) === action);
  }

  private firstGamepad(): Gamepad | null {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return null;
    return navigator.getGamepads().find((pad) => pad !== null) ?? null;
  }

  private recomputeTouchState(): void {
    const entries = [...this.pointers.entries()];
    if (entries.length === 0) {
      this.releaseJoystick();
      this.pinchPrev = null;
      return;
    }
    if (entries.length === 1) {
      const [id, point] = entries[0];
      if (this.joyId === null) {
        this.joyId = id;
        this.joyOrigin = point;
        this.joyPoint = point;
        this.joyStartX = point.x;
        this.joyStartY = point.y;
        this.joyStartTime = performance.now();
        this.joyDragged = false;
        this.scheduleShow();
      } else if (id === this.joyId) {
        this.joyPoint = point;
        const dist = Math.hypot(point.x - this.joyOrigin.x, point.y - this.joyOrigin.y);
        if (!this.joyDragged && dist > TOUCH.dragThresholdPx) {
          this.joyDragged = true;
          this.showJoystick();
        }
      }
      this.pinchPrev = null;
      return;
    }
    this.releaseJoystick();
    const [a, b] = entries.map(([, p]) => p);
    if (this.pinchPrev) {
      const intent = touchPinchIntent(this.pinchPrev[0], this.pinchPrev[1], a, b);
      this.zoomAccum += intent.zoomLog;
      this.rotateAccum += intent.rotateDelta;
    }
    this.pinchPrev = [a, b];
  }

  private joystickIntent() {
    if (this.joyId === null) return { x: 0, y: 0 };
    return touchJoystickIntent(this.joyOrigin, this.joyPoint, TOUCH.joystickRadius);
  }

  /** 搖桿是否可見（原作：拖曳 > 12px 立即顯示，或按住 0.25s）。供測試與 UI 使用。 */
  get joystickVisible(): boolean {
    return this.joystickShown;
  }

  private scheduleShow(): void {
    this.clearShowTimer();
    this.showTimer = setTimeout(() => {
      this.joystickShown = true;
    }, TOUCH.tapMaxMs);
  }

  private showJoystick(): void {
    this.clearShowTimer();
    this.joystickShown = true;
  }

  private clearShowTimer(): void {
    if (this.showTimer !== null) {
      clearTimeout(this.showTimer);
      this.showTimer = null;
    }
  }

  private releaseJoystick(): void {
    this.joyId = null;
    this.joyDragged = false;
    this.clearShowTimer();
    this.joystickShown = false;
  }
}
