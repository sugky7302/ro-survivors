/**
 * 角色資訊視窗的攻擊速度（ASPD）換算（使用者 2026-12-09）。
 *
 * 戰鬥實際使用普攻間隔（ms），這裡只做顯示轉換，不動戰鬥公式：
 * ASPD = 200 − 普攻間隔 ÷ 20，等同每秒次數 = 50 ÷ (200 − ASPD)。
 * 上限 193（間隔 140 ms），與溢出規格一致。
 */

/** 顯示用 ASPD 上限。 */
export const ASPD_MAX = 193;

/** 由普攻間隔換算顯示用 ASPD：四捨五入成整數，夾在 0 與上限之間。 */
export function aspdFromIntervalMs(intervalMs: number): number {
  if (!Number.isFinite(intervalMs) || intervalMs <= 0) return ASPD_MAX;
  return Math.max(0, Math.min(ASPD_MAX, Math.round(200 - intervalMs / 20)));
}

/** 由普攻間隔換算每秒普攻次數（未取整，交給呼叫端依語系格式化）。 */
export function attacksPerSecondFromIntervalMs(intervalMs: number): number {
  if (!Number.isFinite(intervalMs) || intervalMs <= 0) return 0;
  return 1000 / intervalMs;
}

/** 由顯示用 ASPD 反推每秒普攻次數（ASPD 已取整時使用）。 */
export function attacksPerSecondFromAspd(aspd: number): number {
  const quotient = 200 - aspd;
  return quotient > 0 ? 50 / quotient : 0;
}

/**
 * 攻擊速度總計欄文字：普攻逾時（有溢出）時在後面補上實際傷害倍率。
 *
 * `translate` 與 `formatMultiplier` 由呼叫端提供，讓這個純函式不必相依 i18n。
 */
export function formatAttackSpeedTotal(
  value: string,
  overflowMultiplier: number | undefined,
  translate: (key: string, args: Readonly<Record<string, string | number>>) => string,
  formatMultiplier: (value: number) => string,
): string {
  if (overflowMultiplier === undefined) return value;
  return translate('battle.stats.attackSpeedOverflow', {
    value, multiplier: formatMultiplier(overflowMultiplier),
  });
}

/** 攻擊速度列的顯示數值：三欄相加必定等於總計。 */
export interface AttackSpeedRow {
  /** 角色自帶＝武器基礎攻速換算的 ASPD（不含任何加速）。 */
  readonly base: number;
  /** 裝備造成的 ASPD 差值（相對沒有裝備時的階段）。 */
  readonly gear: number;
  /** 局內加成造成的 ASPD 差值（吸收素質加速與四捨五入的誤差）。 */
  readonly run: number;
  /** 戰鬥實際使用的 ASPD。 */
  readonly total: number;
}

/**
 * 由各階段的實際普攻間隔算出 ASPD 分項（使用者 2026-12-09 決定採 C 方案）。
 *
 * - 角色自帶：武器基礎間隔（`spec.cdBase × 1000`，不含任何加速）。
 * - 裝備加成：穿著裝備的階段相對「無裝備但含素質」階段的 ASPD 差。
 * - 局內加成：總計扣掉前兩欄，因此素質、等級、升級卡、料理、祝福與臨時增益都在這裡，
 *   四捨五入的誤差也一併留在這欄，畫面上一樣是「角色自帶 + 裝備 + 局內 = 總計」。
 */
export function buildAttackSpeedRow(
  weaponIntervalMs: number,
  unmountedIntervalMs: number,
  gearIntervalMs: number,
  totalIntervalMs: number,
): AttackSpeedRow {
  const base = aspdFromIntervalMs(weaponIntervalMs);
  const total = aspdFromIntervalMs(totalIntervalMs);
  const gear = aspdFromIntervalMs(gearIntervalMs) - aspdFromIntervalMs(unmountedIntervalMs);
  return { base, gear, run: total - base - gear, total };
}
