/** 新規則的基礎暴擊倍率。 */
export const OVERFLOW_CRIT_BASE = 1.5;

/** ASPD 193 的普攻間隔（毫秒）。 */
export const BASIC_ATTACK_CAP_MS = 140;

/** 可分配給下一階的機率，保留原始值中的整階部分。 */
export interface OverflowOutcome {
  readonly count: number;
  readonly chance: number;
}

/** 取得兩個相鄰階級的機率分布。整階只回傳一筆。 */
export function overflowOutcomes(value: number, maximum = Infinity): readonly OverflowOutcome[] {
  const effective = Number.isFinite(value) ? Math.min(maximum, Math.max(0, value)) : 0;
  const count = Math.floor(effective);
  const chance = effective - count;
  return chance === 0 ? [{ count, chance: 1 }] : [
    { count, chance: 1 - chance }, { count: count + 1, chance },
  ];
}

/** 用呼叫端的一次取樣決定階級。 */
export function rollOverflow(value: number, roll: number, maximum = Infinity): number {
  const effective = Number.isFinite(value) ? Math.min(maximum, Math.max(0, value)) : 0;
  const count = Math.floor(effective);
  return count + Number(roll < effective - count);
}

/** 計算單一暴擊階級的倍率，普通命中保留原傷害。 */
export function overflowCriticalMultiplier(tier: number, criticalMultiplier: number): number {
  if (tier === 0) return 1;
  return (tier + 0.5) * (criticalMultiplier / OVERFLOW_CRIT_BASE);
}

/** 以未取整的普攻冷卻換算上限和溢出。次數以 60 Hz 模擬的實際節拍表示。 */
export function basicAttackOverflow(rawCooldownMs: number) {
  const capped = rawCooldownMs <= BASIC_ATTACK_CAP_MS;
  const cooldownMs = capped ? BASIC_ATTACK_CAP_MS : Math.round(rawCooldownMs);
  const attacksPerSecond = capped ? 1000 / cooldownMs : 60 / Math.ceil(cooldownMs * 60 / 1000 - 1e-9);
  return {
    capped,
    cooldownMs,
    attacksPerSecond,
    damageMultiplier: capped ? 1 + Math.min(2, 0.5 * (BASIC_ATTACK_CAP_MS / rawCooldownMs - 1)) : 1,
  };
}

/** 保留未封頂攻速的小數。溢出只回傳普攻加算值，不改動角色共用增傷。 */
export function basicAttackBonus(rawAspd: number): number {
  return Math.max(0, rawAspd - 193) * 0.12;
}
