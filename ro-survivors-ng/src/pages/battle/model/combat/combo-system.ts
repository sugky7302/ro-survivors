/**
 * 連擊系統（純 TypeScript，零外部依賴）。
 * 對齊 bundle `tS=3, cA=20, Iz=.1, dA=3, aS(c)`：
 * - 擊殺怪物累加連擊並重置 3 秒衰減計時器
 * - 每 20 連擊升 1 階，提供 +10% EXP 倍率（上限 3.0x）與 +3% 傷害加成（上限 1.3x）
 * - 計時歸零則連擊重置，保留本局最高紀錄 `best`
 */

import {
  COMBO_KILLS_PER_TIER,
  COMBO_TIMEOUT_SEC,
  comboDamageMultiplier,
  comboExpMultiplier,
} from '../battle-constants';
import type { BattleComboState } from '../battle-state';

export interface MutableComboState {
  count: number;
  tier: number;
  timerMs: number;
  maxTimerMs: number;
  best: number;
}

export function createComboState(maxTimerMs = COMBO_TIMEOUT_SEC * 1000): MutableComboState {
  return {
    count: 0,
    tier: 0,
    timerMs: 0,
    maxTimerMs: Math.max(500, Math.round(maxTimerMs)),
    best: 0,
  };
}

/** 記錄一次擊殺並回傳是否跨越新連擊階級 */
export function registerComboKill(state: MutableComboState): {
  readonly tieredUp: boolean;
  readonly tier: number;
  readonly count: number;
} {
  state.count += 1;
  state.timerMs = state.maxTimerMs;
  if (state.count > state.best) {
    state.best = state.count;
  }
  const nextTier = Math.floor(state.count / COMBO_KILLS_PER_TIER);
  const tieredUp = nextTier > state.tier;
  state.tier = nextTier;
  return { tieredUp, tier: state.tier, count: state.count };
}

/** 推進連擊倒數計時器 */
export function tickCombo(state: MutableComboState, dtMs: number): void {
  if (state.count <= 0) return;
  state.timerMs -= dtMs;
  if (state.timerMs <= 0) {
    state.count = 0;
    state.tier = 0;
    state.timerMs = 0;
  }
}

/** 轉換為唯讀 BattleComboState */
export function toPublicComboState(state: MutableComboState): BattleComboState {
  return {
    count: state.count,
    tier: state.tier,
    timerMs: Math.max(0, Math.round(state.timerMs)),
    maxTimerMs: state.maxTimerMs,
    best: state.best,
    expBonusMult: comboExpMultiplier(state.count),
    dmgBonusMult: comboDamageMultiplier(state.count),
  };
}
