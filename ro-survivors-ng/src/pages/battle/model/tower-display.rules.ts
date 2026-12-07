/** 無盡之塔樓層模式的顯示條件（原作 Xz render 與 dW）。 */

/** 原作 HUD 計分板：`this.preset ? d("Por pisos") : this.score.toLocaleString()`。 */
export function towerHudScoreText(floorsNext: number | null | undefined, score: number): string {
  return floorsNext !== null && floorsNext !== undefined ? 'Por pisos' : String(score);
}

/** 原作結算 dW：樓層模式隱藏「Puntuación」與「Mejor combo」（`i? "" : ...`）。 */
export function towerSettleShowsScore(floorsNext: number | null | undefined): boolean {
  return floorsNext === null || floorsNext === undefined;
}

/** 原作 go-floor-next：同角色、floor 為正整數，重開樓層模式的 queryParams。 */
export function towerContinueQueryParams(
  characterId: string,
  floor: number,
): { readonly stageId: 'endless'; readonly characterId: string; readonly floor: number } {
  return { stageId: 'endless', characterId, floor: Math.max(1, Math.floor(floor)) };
}

/** 每局新的結算 ID（原作 settleId 唯一，避免第二層被當成重複結算）。 */
export function newRunSettleId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `run_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}
