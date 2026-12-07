import { gamepadCamera, gamepadMove } from './gamepad';
import { gamepadMenuNav } from './grid-navigation';
import { keyAction } from './keyboard';
import { keyboardMove } from './math';
import { touchJoystickIntent, touchPinchIntent, type TouchPoint } from './touch';
import type { InputIntent, InputSourceOptions } from './types';

const JOYSTICK_RADIUS = 60;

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

  attach(): void {
    if (this.attached) return;
    this.attached = true;

    const win = this.target instanceof Window ? this.target : window;
    const keydown = (event: KeyboardEvent): void => {
      const action = keyAction(event.code);
      if (action === 'pause') this.pauseQueued = true;
      else if (action === 'mute') this.muteQueued = true;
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
        this.pointers.delete(event.pointerId);
        if (event.pointerId === this.joyId) this.joyId = null;
        this.pinchPrev = null;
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
    this.joyId = null;
    this.pinchPrev = null;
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
      pause: this.pauseQueued,
      mute: this.muteQueued,
      confirm: this.confirmQueued,
      menuNav,
    };

    this.zoomAccum = 0;
    this.rotateAccum = 0;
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
    const pts = [...this.pointers.values()];
    if (pts.length === 0) {
      this.joyId = null;
      this.pinchPrev = null;
      return;
    }
    if (pts.length === 1) {
      const point = pts[0];
      if (this.joyId === null) {
        this.joyId = [...this.pointers.keys()][0];
        this.joyOrigin = point;
      }
      this.joyPoint = point;
      this.pinchPrev = null;
      return;
    }
    const [a, b] = pts;
    if (this.pinchPrev) {
      const intent = touchPinchIntent(this.pinchPrev[0], this.pinchPrev[1], a, b);
      this.zoomAccum += intent.zoomLog;
      this.rotateAccum += intent.rotateDelta;
    }
    this.pinchPrev = [a, b];
  }

  private joystickIntent() {
    if (this.joyId === null) return { x: 0, y: 0 };
    return touchJoystickIntent(this.joyOrigin, this.joyPoint, JOYSTICK_RADIUS);
  }
}
