/** 固定時間步進的純函式。 */

export interface FixedStepResult {
  /** 剩餘未消費的累積時間，毫秒。 */
  accumulatorMs: number;
  /** 本幀應執行的固定步數。 */
  fixedSteps: number;
}

/**
 * 累加 delta 並切出固定步數。
 * 超過 maxSteps 時捨棄多餘累積，避免「死亡螺旋」。
 */
export function accumulateFixedSteps(
  accumulatorMs: number,
  deltaMs: number,
  fixedStepMs: number,
  maxSteps = 10,
): FixedStepResult {
  let acc = accumulatorMs + deltaMs;
  let steps = 0;
  while (acc >= fixedStepMs && steps < maxSteps) {
    acc -= fixedStepMs;
    steps += 1;
  }
  if (steps >= maxSteps) {
    acc = 0;
  }
  return { accumulatorMs: acc, fixedSteps: steps };
}
