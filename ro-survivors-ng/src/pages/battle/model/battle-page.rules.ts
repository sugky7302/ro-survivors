/** 戰鬥頁的純規則（DPS 面板節流與背景自動暫停判斷）。 */

export const DPS_UPDATE_INTERVAL_MS = 500;

/** 原作 DPS 面板：開啟時每 500 ms 至多更新一次，關閉時不更新。 */
export function shouldUpdateDps(
  showDps: boolean,
  nowMs: number,
  lastUpdateMs: number,
  intervalMs: number = DPS_UPDATE_INTERVAL_MS,
): boolean {
  return showDps && nowMs - lastUpdateMs >= intervalMs;
}

/** 原作 autoPause：切換分頁且偏好開啟、本局 running、無對話與結算時自動暫停。 */
export function shouldAutoPause(
  autoPause: boolean,
  phase: string,
  hasDialogue: boolean,
  hasSummary: boolean,
): boolean {
  return autoPause && phase === 'running' && !hasDialogue && !hasSummary;
}

/** DPS 面板切換後的新值（K 鍵或按鈕共用）。 */
export function dpsToggleNext(current: boolean): boolean {
  return !current;
}

/** DPS 面板記憶值（ro-survivors.dps-open）。 */
export function dpsMemoryValue(open: boolean): string {
  return open ? '1' : '0';
}
