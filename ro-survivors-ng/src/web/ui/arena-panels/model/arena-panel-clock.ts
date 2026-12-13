import type { BattleState } from '@game';
import { buildDpsView } from './hud/live-dps';

const HUD_INTERVAL_MS = 100;
const STAT_VIEW_INTERVAL_MS = 500;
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

/** 每個場次持有一份取樣時間。HUD、能力值與 DPS 使用同一模擬步的資料。 */
export class ArenaPanelClock {
  private hudAt = 0;
  private dpsAt = 0;
  private statsAt = 0;

  /** 開啟能力值視窗時已立即讀取分項，下一次取樣從此刻起算。 */
  markStatsRead(): void {
    this.statsAt = performance.now();
  }

  /** 略過兩次 HUD 更新之間的畫格。計時換秒或強制發佈時同步更新可見的 DPS。 */
  sample(state: BattleState, immediate: boolean, statsOpen: boolean, showDps: boolean, lastSec?: number) {
    const now = performance.now();
    if (!immediate && now - this.hudAt < HUD_INTERVAL_MS) return null;
    this.hudAt = now;
    const stats = statsOpen && now - this.statsAt >= STAT_VIEW_INTERVAL_MS;
    if (stats) this.statsAt = now;
    const elapsedSec = state.wave.elapsedMs / 1000;
    const clockChanged = Math.floor(elapsedSec) !== Math.floor(lastSec ?? -1);
    const updateDps = showDps && (immediate || clockChanged || shouldUpdateDps(showDps, now, this.dpsAt));
    if (updateDps) this.dpsAt = now;
    return { stats, dps: updateDps ? buildDpsView(state.damageLog, elapsedSec) : null };
  }
}
