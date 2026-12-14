/** 倍速只增加固定步的次數。步進回傳 false 時立即等待下一輪。 */
export function runBattleSteps(steps: number, step: (remaining: number) => boolean): void {
  for (let i = 0; i < steps; i++) {
    if (!step(steps - i - 1)) return;
  }
}
