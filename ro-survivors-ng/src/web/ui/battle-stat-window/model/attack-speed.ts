export {
  basicAttackOverflowForStats, rawSkillCooldownMs, ASPD_MAX, aspdFromIntervalMs,
  attacksPerSecondFromIntervalMs, attacksPerSecondFromAspd, type AttackSpeedRow, buildAttackSpeedRow,
} from '@game/stages';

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
