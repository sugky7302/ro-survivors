import { accumulateFixedSteps } from './fixed-timestep';
import type { GameLoopOptions, TickState } from './types';

const DEFAULT_FIXED_STEP_MS = 1000 / 60;
const DEFAULT_MAX_DELTA_MS = 250;
const DEFAULT_MAX_STEPS = 10;

/**
 * 以 requestAnimationFrame 驅動的固定時間步進迴圈。
 * 純 TypeScript，不依賴 Angular；在 change detection 之外執行。
 */
export class GameLoop {
  private readonly fixedStepMs: number;
  private readonly maxDeltaMs: number;
  private readonly maxSteps: number;
  private readonly requestFrame: (cb: FrameRequestCallback) => number;
  private readonly cancelFrame: (id: number) => void;

  private accumulatorMs = 0;
  private lastTime: number | null = null;
  private lastRenderTime: number | null = null;
  private renderIntervalMs = 0;
  private pendingRenderMs = 0;
  private elapsedMs = 0;
  private frameId: number | null = null;
  private _running = false;
  private _paused = false;

  constructor(private readonly options: GameLoopOptions = {}) {
    this.fixedStepMs = options.fixedStepMs ?? DEFAULT_FIXED_STEP_MS;
    this.maxDeltaMs = options.maxDeltaMs ?? DEFAULT_MAX_DELTA_MS;
    this.maxSteps = options.maxSteps ?? DEFAULT_MAX_STEPS;
    this.requestFrame = options.requestFrame ?? ((cb) => requestAnimationFrame(cb));
    this.cancelFrame = options.cancelFrame ?? ((id) => cancelAnimationFrame(id));
  }

  get running(): boolean {
    return this._running;
  }

  get paused(): boolean {
    return this._paused;
  }

  get elapsed(): number {
    return this.elapsedMs;
  }

  start(): void {
    if (this._running) return;
    this._running = true;
    this._paused = false;
    this.lastTime = null;
    this.lastRenderTime = null;
    globalThis.document?.addEventListener('visibilitychange', this.handleVisibility);
    this.scheduleFrame();
  }

  stop(): void {
    if (!this._running && this.frameId === null) return;
    this._running = false;
    this._paused = false;
    globalThis.document?.removeEventListener('visibilitychange', this.handleVisibility);
    this.cancelScheduledFrame();
    this.lastTime = null;
    this.lastRenderTime = null;
    this.accumulatorMs = 0;
    this.pendingRenderMs = 0;
  }

  pause(): void {
    this._paused = true;
    this.pendingRenderMs = 0;
  }

  resume(): void {
    this._paused = false;
    this.lastTime = null;
    this.lastRenderTime = null;
  }

  /** 立即更新渲染上限。0 代表不限速。固定步進不受渲染頻率影響。 */
  setFpsLimit(fps: number): void {
    const intervalMs = Number.isFinite(fps) && fps > 0 ? 1000 / fps : 0;
    if (this.renderIntervalMs === intervalMs) return;
    this.renderIntervalMs = intervalMs;
    this.lastRenderTime = null;
  }

  /** 以指定時間戳推進一幀；供測試或自訂驅動使用。 */
  advance(timestampMs: number): void {
    if (!this._running) return;
    if (this.lastTime === null) this.lastTime = timestampMs;
    const rawDeltaMs = timestampMs - this.lastTime;
    this.lastTime = timestampMs;
    const deltaMs = Math.max(0, Math.min(rawDeltaMs, this.maxDeltaMs));
    if (this._paused) return;
    this.elapsedMs += deltaMs;
    this.pendingRenderMs += deltaMs;
    const acc = accumulateFixedSteps(this.accumulatorMs, deltaMs, this.fixedStepMs, this.maxSteps);
    this.accumulatorMs = acc.accumulatorMs;
    const state = (): TickState => ({
      deltaMs,
      elapsedMs: this.elapsedMs,
      fixedSteps: acc.fixedSteps,
      alpha: acc.accumulatorMs / this.fixedStepMs,
      renderDeltaMs: this.pendingRenderMs,
      running: this._running,
    });
    for (let i = 0; i < acc.fixedSteps; i += 1) {
      this.options.onUpdate?.(state());
    }
    const sinceRender = timestampMs - (this.lastRenderTime ?? timestampMs);
    if (!this.renderIntervalMs || this.lastRenderTime === null || sinceRender + 1e-6 >= this.renderIntervalMs) {
      if (!this.renderIntervalMs || this.lastRenderTime === null) {
        this.lastRenderTime = timestampMs;
      } else {
        // 原作 Ticker 保留幀間餘數，避免時間戳的小數誤差累積成降速。
        this.lastRenderTime += Math.floor((sinceRender + 1e-6) / this.renderIntervalMs) * this.renderIntervalMs;
      }
      const renderState = state();
      this.pendingRenderMs = 0;
      this.options.onRender?.(renderState);
    }
  }

  private scheduleFrame(): void {
    if (!this._running || this.frameId !== null || globalThis.document?.hidden) return;
    this.frameId = this.requestFrame(this.frame);
  }

  private cancelScheduledFrame(): void {
    if (this.frameId === null) return;
    this.cancelFrame(this.frameId);
    this.frameId = null;
  }

  private handleVisibility = (): void => {
    this.lastTime = null;
    this.lastRenderTime = null;
    this.pendingRenderMs = 0;
    if (globalThis.document?.hidden) this.cancelScheduledFrame();
    else this.scheduleFrame();
  };

  private frame: FrameRequestCallback = (time) => {
    this.frameId = null;
    if (!this._running || globalThis.document?.hidden) return;
    this.advance(time);
    this.scheduleFrame();
  };
}
