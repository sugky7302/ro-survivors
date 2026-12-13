import { accumulateFixedSteps } from './fixed-timestep';

/** 定義模擬步長與追趕上限。時間單位為毫秒。 */
export interface FrameClockOptions {
  readonly fixedStepMs?: number;
  readonly maxDeltaMs?: number;
  readonly maxSteps?: number;
}

/** 同一幀內所有模擬步共用的時間資料。插值比例只供渲染使用。 */
export interface FrameTime {
  readonly deltaMs: number;
  readonly fixedSteps: number;
  readonly alpha: number;
}

/** 由宿主提供時間戳。每局獨立計算固定步與渲染間隔，不讀取系統時鐘。 */
export class FrameClock {
  private readonly stepMs: number;
  private readonly maxDeltaMs: number;
  private readonly maxSteps: number;
  private remainderMs = 0;
  private previousMs: number | null = null;
  private lastRenderMs: number | null = null;
  private intervalMs = 0;
  private pendingMs = 0;
  private totalMs = 0;
  private suspended = false;

  /** 預設每秒模擬 60 步。每幀最多計入 250 毫秒，最多補跑 10 步。 */
  constructor(options: FrameClockOptions = {}) {
    this.stepMs = options.fixedStepMs ?? 1000 / 60;
    this.maxDeltaMs = options.maxDeltaMs ?? 250;
    this.maxSteps = options.maxSteps ?? 10;
  }

  /** 累計未暫停的時間，包含超過補跑上限的幀內時間。 */
  get elapsedMs(): number { return this.totalMs; }

  /** 回報宿主是否已暫停模擬。 */
  get paused(): boolean { return this.suspended; }

  /** 回報自上次渲染後累積的可見時間。 */
  get renderDeltaMs(): number { return this.pendingMs; }

  /** 分頁切換時捨棄渲染等待時間，保留未完成的模擬步。 */
  resetBaseline(): void {
    this.previousMs = this.lastRenderMs = null;
    this.pendingMs = 0;
  }

  /** 停止後丟棄未完成的模擬步。保留累計時間與限幀設定。 */
  stop(): void {
    this.suspended = false;
    this.resetBaseline();
    this.remainderMs = 0;
  }

  /** 暫停期間不更新畫面，恢復時保留原來的插值比例。 */
  pause(): void {
    this.suspended = true;
    this.pendingMs = 0;
  }

  /** 以恢復後第一個時間戳重新計時，略過背景時間。 */
  resume(): void {
    this.suspended = false;
    this.previousMs = this.lastRenderMs = null;
  }

  /** 調整渲染頻率。非正值或非有限值解除限制，不改變模擬步數。 */
  setFpsLimit(fps: number): void {
    const intervalMs = Number.isFinite(fps) && fps > 0 ? 1000 / fps : 0;
    if (this.intervalMs === intervalMs) return;
    this.intervalMs = intervalMs;
    this.lastRenderMs = null;
  }

  /** 每個宿主時間戳只呼叫一次。暫停時不交付任何步進資料。 */
  advance(timestampMs: number): FrameTime | undefined {
    if (this.suspended) return;
    const rawMs = timestampMs - (this.previousMs ?? timestampMs);
    this.previousMs = timestampMs;
    const deltaMs = Math.max(0, Math.min(rawMs, this.maxDeltaMs));
    this.totalMs += deltaMs;
    this.pendingMs += deltaMs;
    const result = accumulateFixedSteps(this.remainderMs, deltaMs, this.stepMs, this.maxSteps);
    this.remainderMs = result.accumulatorMs;
    return { deltaMs, fixedSteps: result.fixedSteps, alpha: this.remainderMs / this.stepMs };
  }

  /** advance 交付步進資料後呼叫一次。即使回呼暫停模擬，這一幀仍可完成渲染。 */
  takeRenderDelta(timestampMs: number): number | undefined {
    const sinceRender = timestampMs - (this.lastRenderMs ?? timestampMs);
    if (this.intervalMs && this.lastRenderMs !== null) {
      // 保留幀間餘數，避免小數時間戳讓渲染頻率逐漸降低。
      const intervals = Math.floor((sinceRender + 1e-6) / this.intervalMs);
      if (intervals < 1) return;
      this.lastRenderMs += intervals * this.intervalMs;
    } else {
      this.lastRenderMs = timestampMs;
    }
    const delta = this.pendingMs;
    this.pendingMs = 0;
    return delta;
  }
}
