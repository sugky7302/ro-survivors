/** 暫停選單的樓層模式讀取與退出按鈕規則。
 * 來源：main `btn-quit`（暫停時文字與點擊）與 Xz `get floors(){return this.preset!==null}`。
 * - 樓層模式（Por pisos）：`endless.floors` truthy → 文字「Salir (sigues en este piso)」，點擊直接退出。
 * - 無盡波次模式：文字「Guardar y salir (solo una vez)」（已用過則「Terminar y salir」）。
 */

/** 原作 `!!endless.floors`：樓層模式判定（floorsNext 非 null 即樓層模式）。 */
export function isTowerFloorMode(floorsNext: number | null | undefined): boolean {
  return floorsNext !== null && floorsNext !== undefined;
}

/** 依實際退出動作選擇按鈕文字。樓層模式會保留目前樓層的進度。 */
export function pauseQuitLabel(endless: boolean, floorMode: boolean, saveUsed: boolean, canSuspend: boolean): string {
  if (endless && floorMode) return 'battle.pause.exitFloor';
  if (pauseQuitAction(endless, floorMode, saveUsed, canSuspend) === PauseQuitAction.Abort) return 'battle.pause.endAndExit';
  return endless ? 'battle.pause.saveAndExitOnce' : 'battle.pause.suspendAndExit';
}

export const PauseQuitAction = {
  Abort: 'abort',
  Suspend: 'suspend',
} as const;

/** 區分直接放棄與保留進度後離場。 */
export type PauseQuitAction = (typeof PauseQuitAction)[keyof typeof PauseQuitAction];

/** 原作 btn-quit 點擊：樓層模式或已用暫存 → abort；否則可暫存時 suspend。 */
export function pauseQuitAction(
  endless: boolean,
  floorMode: boolean,
  saveUsed: boolean,
  canSuspend: boolean,
): PauseQuitAction {
  if (endless && (floorMode || saveUsed)) return 'abort';
  return canSuspend ? 'suspend' : 'abort';
}
