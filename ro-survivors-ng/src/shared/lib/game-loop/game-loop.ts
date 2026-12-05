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
    this.frameId = this.requestFrame(this.frame);
  }

  stop(): void {
    if (!this._running && this.frameId === null) return;
    this._running = false;
    this._paused = false;
    if (this.frameId !== null) {
      this.cancelFrame(this.frameId);
      this.frameId = null;
    }
    this.lastTime = null;
    this.accumulatorMs = 0;
  }

  pause(): void {
    this._paused = true;
  }

  resume(): void {
    this._paused = false;
    this.lastTime = null;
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
    const acc = accumulateFixedSteps(this.accumulatorMs, deltaMs, this.fixedStepMs, this.maxSteps);
    this.accumulatorMs = acc.accumulatorMs;
    const state = (): TickState => ({
      deltaMs,
      elapsedMs: this.elapsedMs,
      fixedSteps: acc.fixedSteps,
      running: this._running,
    });
    for (let i = 0; i < acc.fixedSteps; i += 1) {
      this.options.onUpdate?.(state());
    }
    this.options.onRender?.(state());
  }

  private frame: FrameRequestCallback = (time) => {
    if (!this._running) return;
    this.advance(time);
    if (this._running) {
      this.frameId = this.requestFrame(this.frame);
    }
  };
}
