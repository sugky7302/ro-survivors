/** 遊戲迴圈的型別定義。 */

/** 一幀的步進狀態。 */
export interface TickState {
  /** 本幀的（夾鉗後）時間差，毫秒。 */
  deltaMs: number;
  /** 自開始以來的總時間，毫秒。 */
  elapsedMs: number;
  /** 本幀執行的固定步數。 */
  fixedSteps: number;
  /** 固定步進後剩餘的時間比例，供渲染插值。 */
  alpha: number;
  /** 距上一次渲染的可見時間，含 FPS 上限略過的幀。 */
  renderDeltaMs: number;
  /** 迴圈是否仍在執行。 */
  running: boolean;
}

/** 遊戲迴圈選項。 */
export interface GameLoopOptions {
  /** 固定步長，毫秒。預設 1000/60。 */
  fixedStepMs?: number;
  /** 單幀最大時間差，毫秒。預設 250。 */
  maxDeltaMs?: number;
  /** 單幀最多補跑的固定步數，避免死亡螺旋。預設 10。 */
  maxSteps?: number;
  /** 每個固定步呼叫一次（遊戲邏輯）。 */
  onUpdate?: (tick: TickState) => void;
  /** 每幀呼叫一次（渲染）。 */
  onRender?: (tick: TickState) => void;
  /** 注入的 requestAnimationFrame（測試用）。 */
  requestFrame?: (cb: FrameRequestCallback) => number;
  /** 注入的 cancelAnimationFrame（測試用）。 */
  cancelFrame?: (id: number) => void;
}
