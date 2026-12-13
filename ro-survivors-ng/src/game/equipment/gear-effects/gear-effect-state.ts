/**
 * 裝備效果的執行期狀態。
 *
 * 冷卻、計時器與計數都跟著局內快照保存，續玩與塔樓重播會沿用同一份狀態；
 * 舊快照沒有這個欄位時視為「沒有任何效果」。
 */
export interface GearEffectState {
  /** 觸發冷卻剩餘毫秒（例如霜棺、殘影步）。 */
  readonly cooldowns: Record<string, number>;
  /** 增益或狀態的剩餘毫秒（例如守夜、星火、靜默守望）。 */
  readonly timers: Record<string, number>;
  /** 累積計數（例如匠擊的第幾次普攻、囤積的結晶數）。 */
  readonly counters: Record<string, number>;
  /** 本局累計觸發次數，供 HUD 顯示。 */
  readonly totals: Record<string, number>;
}

/** 建立空的裝備效果狀態。 */
export function createGearEffectState(): GearEffectState {
  return { cooldowns: {}, timers: {}, counters: {}, totals: {} };
}

/** 讀取可選的裝備效果狀態；缺少或格式不對時回傳 undefined。 */
export function restoreGearEffectState(raw: unknown): GearEffectState | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const record = raw as Record<string, unknown>;
  const readMap = (key: string): Record<string, number> => {
    const value = record[key];
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    const out: Record<string, number> = {};
    for (const [name, amount] of Object.entries(value as Record<string, unknown>)) {
      if (typeof amount === 'number' && Number.isFinite(amount) && amount !== 0) out[name] = amount;
    }
    return out;
  };
  return {
    cooldowns: readMap('cooldowns'),
    timers: readMap('timers'),
    counters: readMap('counters'),
    totals: readMap('totals'),
  };
}

/** 累計一次觸發，HUD 與測試都讀這個計數。 */
export function countGearTrigger(state: GearEffectState, id: string): void {
  state.totals[id] = (state.totals[id] ?? 0) + 1;
}

/** 冷卻是否已結束；沒設定過視為可用。 */
export function gearCooldownReady(state: GearEffectState, id: string): boolean {
  return (state.cooldowns[id] ?? 0) <= 0;
}

/** 設定冷卻毫秒。 */
export function setGearCooldown(state: GearEffectState, id: string, ms: number): void {
  state.cooldowns[id] = Math.max(0, ms);
}

/** 增益或狀態是否仍在作用中。 */
export function gearTimerActive(state: GearEffectState, id: string): boolean {
  return (state.timers[id] ?? 0) > 0;
}
