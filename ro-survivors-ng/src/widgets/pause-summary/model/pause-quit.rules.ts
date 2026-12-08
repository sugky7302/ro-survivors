/** 暫停選單的樓層模式讀取與退出按鈕規則。
 * 來源：main `btn-quit`（暫停時文字與點擊）與 Xz `get floors(){return this.preset!==null}`。
 * - 樓層模式（Por pisos）：`endless.floors` truthy → 文字「Salir (sigues en este piso)」，點擊直接退出。
 * - 無盡波次模式：文字「Guardar y salir (solo una vez)」（已用過則「Terminar y salir」）。
 */

/** 原作 `!!endless.floors`：樓層模式判定（floorsNext 非 null 即樓層模式）。 */
export function isTowerFloorMode(floorsNext: number | null | undefined): boolean {
  return floorsNext !== null && floorsNext !== undefined;
}

/** 原作 btn-quit 文字。 */
export function pauseQuitLabel(endless: boolean, floorMode: boolean, saveUsed: boolean): string {
  if (!endless) return 'battle.pause.exitToMenu';
  if (floorMode) return 'battle.pause.exitFloor';
  return saveUsed ? 'battle.pause.endAndExit' : 'battle.pause.saveAndExitOnce';
}

export type PauseQuitAction = 'abort' | 'suspend';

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
