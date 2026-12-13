import { FrameClock } from '@engine';
import type { GameLoopOptions, TickState } from './types';

/** 在 Angular 外排程瀏覽器影格，將時間戳交給單一固定步時鐘。 */
export class GameLoop {
  private readonly clock: FrameClock;
  private readonly requestFrame: (cb: FrameRequestCallback) => number;
  private readonly cancelFrame: (id: number) => void;
  private frameId: number | null = null;
  private active = false;

  /** 可以注入排程器供測試使用。建立後須呼叫 start 才會排程。 */
  constructor(private readonly options: GameLoopOptions = {}) {
    this.clock = new FrameClock(options);
    this.requestFrame = options.requestFrame ?? ((cb) => requestAnimationFrame(cb));
    this.cancelFrame = options.cancelFrame ?? ((id) => cancelAnimationFrame(id));
  }

  /** 迴圈暫停期間仍保有排程。 */
  get running(): boolean { return this.active; }

  /** 回報是否暫停固定步與渲染。 */
  get paused(): boolean { return this.clock.paused; }

  /** 回報排除背景及暫停期間的累計毫秒數。 */
  get elapsed(): number { return this.clock.elapsedMs; }

  /** 開始監聽分頁狀態。重複啟動不會建立第二條排程。 */
  start(): void {
    if (this.active) return;
    this.active = true;
    this.clock.resume();
    globalThis.document?.addEventListener('visibilitychange', this.handleVisibility);
    this.scheduleFrame();
  }

  /** 離場時取消排程與監聽，捨棄未完成的模擬步。 */
  stop(): void {
    if (!this.active && this.frameId === null) return;
    this.active = false;
    globalThis.document?.removeEventListener('visibilitychange', this.handleVisibility);
    this.cancelScheduledFrame();
    this.clock.stop();
  }

  /** 暫停模擬與渲染，保留固定步餘數。 */
  pause(): void { this.clock.pause(); }

  /** 恢復後從下一個時間戳重新計時。 */
  resume(): void { this.clock.resume(); }

  /** 限制渲染頻率。零表示不限速，固定步進不受影響。 */
  setFpsLimit(fps: number): void { this.clock.setFpsLimit(fps); }

  /** 以宿主時間戳推進一幀。先完成固定步，再依渲染頻率交付畫面。 */
  advance(timestampMs: number): void {
    if (!this.active) return;
    const time = this.clock.advance(timestampMs);
    if (!time) return;
    /** 在回呼前讀取迴圈狀態，反映同幀稍早回呼造成的變更。 */
    const state = (renderDeltaMs: number): TickState => ({
      ...time, elapsedMs: this.clock.elapsedMs, renderDeltaMs, running: this.active,
    });
    for (let i = 0; i < time.fixedSteps; i += 1) {
      this.options.onUpdate?.(state(this.clock.renderDeltaMs));
      if (!this.active) return;
    }
    const delta = this.clock.takeRenderDelta(timestampMs);
    if (delta !== undefined) this.options.onRender?.(state(delta));
  }

  /** 只在前景且沒有待執行影格時排程。 */
  private scheduleFrame(): void {
    if (!this.active || this.frameId !== null || globalThis.document?.hidden) return;
    this.frameId = this.requestFrame(this.frame);
  }

  /** 取消尚未執行的唯一影格，允許下次重新排程。 */
  private cancelScheduledFrame(): void {
    if (this.frameId === null) return;
    this.cancelFrame(this.frameId);
    this.frameId = null;
  }

  /** 略過分頁隱藏期間的時間，避免回到前景時一次補跑。 */
  private handleVisibility = (): void => {
    this.clock.resetBaseline();
    if (globalThis.document?.hidden) this.cancelScheduledFrame();
    else this.scheduleFrame();
  };

  /** 消耗目前排程。若回呼已停止迴圈，則不再排程。 */
  private frame: FrameRequestCallback = (time) => {
    this.frameId = null;
    if (!this.active || globalThis.document?.hidden) return;
    this.advance(time);
    this.scheduleFrame();
  };
}
