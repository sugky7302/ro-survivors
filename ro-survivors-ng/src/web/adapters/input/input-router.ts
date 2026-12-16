import { stepMouseFollow } from '@engine';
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
  private suspended = false;
  private mouse?: { x: number; y: number; remaining: number };
  private readonly onPoint?: InputSourceOptions['onPoint'];

  /** 保存輸入目標與裝置設定，呼叫 attach 才安裝監聽。 */
  constructor(
    private readonly target: HTMLElement | Window,
    options: InputSourceOptions = {},
  ) {
    this.onPoint = options.onPoint;
    this.gamepadEnabled = options.gamepadEnabled ?? true;
  }

  /** 控制下一次取樣是否讀取手把。 */
  setGamepadEnabled(enabled: boolean): void {
    this.gamepadEnabled = enabled;
  }

  /** 放開遊戲按鍵。聊天獲得鍵盤焦點時丟棄尚未處理的按鍵。 */
  clearKeyboard(): void {
    this.mouse = undefined;
    this.pressed.clear();
    this.pauseQueued = this.muteQueued = this.confirmQueued = false;
  }

  /** 開始收集遊戲輸入。重複呼叫時沿用已註冊的監聽。 */
  attach(): void {
    if (this.attached) return;
    this.attached = true;
    this.suspended = false;

    const win = this.target instanceof Window ? this.target : window;
    /** 讓輸入法、對話框與聊天先處理鍵盤操作。 */
    const keydown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.isComposing || (event.target instanceof Element && event.target.closest(
        '[data-chat-panel], dialog[open], input, textarea, select, [contenteditable="true"]',
      ))) return;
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
    /** 即使焦點轉移也要移除放開的按鍵。 */
    const keyup = (event: KeyboardEvent): void => {
      this.pressed.delete(event.code);
    };
    /** 視窗失焦或分頁隱藏時收不到 keyup 與 pointerup，必須清掉，否則角色會一直走。 */
    const release = (): void => this.clearKeyboard();
    const hidden = (): void => { if (win.document.hidden) this.clearKeyboard(); };
    win.addEventListener('keydown', keydown);
    win.addEventListener('keyup', keyup);
    win.addEventListener('blur', release);
    win.document.addEventListener('visibilitychange', hidden);
    this.cleanups.push(() => {
      win.removeEventListener('keydown', keydown);
      win.removeEventListener('keyup', keyup);
      win.removeEventListener('blur', release);
      win.document.removeEventListener('visibilitychange', hidden);
    });

    if (this.target instanceof HTMLElement) {
      const el = this.target;
      /** 累計滾輪縮放，避免同時捲動頁面。 */
      const wheel = (event: WheelEvent): void => {
        this.zoomAccum -= event.deltaY * 0.001;
        event.preventDefault();
      };
      el.addEventListener('wheel', wheel, { passive: false });
      this.cleanups.push(() => el.removeEventListener('wheel', wheel));

      /** 依指標種類啟動滑鼠點地、鏡頭旋轉或觸控搖桿。 */
      const down = (event: PointerEvent): void => {
        if (event.pointerType === 'mouse' && event.button === 0 && this.onPoint) {
          const rect = el.getBoundingClientRect();
          this.mouse = { x: event.clientX - rect.left, y: event.clientY - rect.top, remaining: 0 };
          this.onPoint(this.mouse.x, this.mouse.y);
          return;
        }
        if (event.button === 2) {
          this.dragX = event.clientX;
          return;
        }
        // 原作只綁 touchstart：滑鼠／筆的左鍵不啟動搖桿。
        if (event.pointerType !== 'touch') return;
        this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        this.recomputeTouchState();
      };
      /** 追蹤按住的滑鼠或已登記的觸點，略過其他游標。 */
      const move = (event: PointerEvent): void => {
        // 在視窗外放開滑鼠時收不到 pointerup；沒按著左鍵就停止跟隨。
        if (this.mouse && event.pointerType === 'mouse' && (event.buttons & 1) === 0) this.mouse = undefined;
        if (this.mouse && event.pointerType === 'mouse') {
          const rect = el.getBoundingClientRect();
          this.mouse.x = event.clientX - rect.left;
          this.mouse.y = event.clientY - rect.top;
        }
        if (this.dragX !== null) {
          this.rotateAccum -= (event.clientX - this.dragX) * 0.005;
          this.dragX = event.clientX;
          return;
        }
        if (!this.pointers.has(event.pointerId)) return;
        this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        this.recomputeTouchState();
      };
      /** 結束拖曳並依觸控時長與位移辨識單次輕點。 */
      const up = (event: PointerEvent): void => {
        if (event.button === 2) {
          this.dragX = null;
          return;
        }
        if (!this.pointers.has(event.pointerId)) return;
        const wasJoystick = event.pointerId === this.joyId;
        this.pointers.delete(event.pointerId);
        if (event.type === 'pointerup' && wasJoystick && !this.joyDragged && performance.now() - this.joyStartTime < TOUCH.tapMaxMs) {
          this.tapQueued = { x: this.joyStartX, y: this.joyStartY };
        }
        this.recomputeTouchState();
      };
      /** 放開滑鼠時，即使游標已移出畫布也停止追蹤。 */
      const releaseMouse = (event: PointerEvent): void => {
        if (event.pointerType === 'mouse' && (event.button === 0 || event.type === 'pointercancel')) this.mouse = undefined;
      };
      if (this.onPoint) {
        win.addEventListener('pointerup', releaseMouse);
        win.addEventListener('pointercancel', releaseMouse);
      }
      /** 保留右鍵拖曳操作，不開啟畫布的瀏覽器選單。 */
      const contextmenu = (event: MouseEvent): void => event.preventDefault();
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('contextmenu', contextmenu);
      this.cleanups.push(() => {
        win.removeEventListener('pointerup', releaseMouse);
        win.removeEventListener('pointercancel', releaseMouse);
        el.removeEventListener('pointerdown', down);
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', up);
        el.removeEventListener('pointercancel', up);
        el.removeEventListener('contextmenu', contextmenu);
      });
    }
  }

  /** 卸除監聽並丟棄未交付的輸入。重新掛載前停止輪詢手把。 */
  detach(): void {
    for (const cleanup of this.cleanups) cleanup();
    this.cleanups.length = 0;
    this.attached = false;
    this.suspended = true;
    this.clearKeyboard();
    this.zoomAccum = this.rotateAccum = 0;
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
    if (this.gamepadEnabled && !this.suspended) {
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

  /** 對話、選單及重播讓出操作權後，才依固定步交付輕點與滑鼠按住跟隨。 */
  applyPointer(tap: InputIntent['tap'], dtSec: number): void {
    if (!this.onPoint || this.suspended || !(this.target instanceof HTMLElement)) return;
    if (tap) {
      const rect = this.target.getBoundingClientRect();
      this.onPoint(tap.x - rect.left, tap.y - rect.top);
    }
    const mouse = this.mouse;
    if (!mouse) return;
    const follow = stepMouseFollow(mouse.remaining, dtSec);
    mouse.remaining = follow.accum;
    if (follow.refire) this.onPoint(mouse.x, mouse.y);
  }

  /** 合併四個方向鍵並正規化斜向移動。 */
  private keyboardMoveIntent() {
    return keyboardMove({
      up: this.isHeld('moveUp'),
      down: this.isHeld('moveDown'),
      left: this.isHeld('moveLeft'),
      right: this.isHeld('moveRight'),
    });
  }

  /** 依左右旋轉動作取得相機軸，反向按鍵同時按下時抵銷。 */
  private keyboardRotate(): number {
    // 原作 s=(q-e)-look.x：Q（rotateLeft）為正。
    return (this.isHeld('rotateLeft') ? 1 : 0) - (this.isHeld('rotateRight') ? 1 : 0);
  }

  /** 檢查任一綁定按鍵是否仍啟用此動作。 */
  private isHeld(action: ReturnType<typeof keyAction>): boolean {
    return [...this.pressed].some((code) => keyAction(code) === action);
  }

  /** 取得第一支可用手把，裝置不支援時回傳空值。 */
  private firstGamepad(): Gamepad | null {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return null;
    // 只接受標準對應的手把；非標準的 HID 裝置靜止時軸值不為 0，會讓角色自己走。
    return navigator.getGamepads().find((pad) => pad !== null && pad.connected && pad.mapping === 'standard') ?? null;
  }

  /** 依觸點數量切換單指搖桿與雙指縮放，清空過期手勢。 */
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

  /** 將觸點位移投影至搖桿半徑，未觸控時回傳零向量。 */
  private joystickIntent() {
    if (this.joyId === null) return { x: 0, y: 0 };
    return touchJoystickIntent(this.joyOrigin, this.joyPoint, TOUCH.joystickRadius);
  }

  /** 搖桿是否可見（原作：拖曳 > 12px 立即顯示，或按住 0.25s）。供測試與 UI 使用。 */
  get joystickVisible(): boolean {
    return this.joystickShown;
  }

  /** 排程長按顯示搖桿，替換上一次尚未觸發的計時器。 */
  private scheduleShow(): void {
    this.clearShowTimer();
    this.showTimer = setTimeout(() => {
      this.joystickShown = true;
    }, TOUCH.tapMaxMs);
  }

  /** 拖曳達到門檻時略過剩餘的長按等待。 */
  private showJoystick(): void {
    this.clearShowTimer();
    this.joystickShown = true;
  }

  /** 取消待顯示的搖桿，避免離場後重新顯示。 */
  private clearShowTimer(): void {
    if (this.showTimer !== null) {
      clearTimeout(this.showTimer);
      this.showTimer = null;
    }
  }

  /** 結束單指手勢並撤銷所有待顯示的搖桿狀態。 */
  private releaseJoystick(): void {
    this.joyId = null;
    this.joyDragged = false;
    this.clearShowTimer();
    this.joystickShown = false;
  }
}
