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
