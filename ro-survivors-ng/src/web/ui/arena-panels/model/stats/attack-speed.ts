import type { BattleSimulator, BattleSkillTooltipStats } from '@game/stages';
import {
  aspdFromIntervalMs, attacksPerSecondFromIntervalMs, formatAttackSpeedTotal, formatCriticalYield, formatDoubleCastYield, type BattleAttackSpeedRowView,
} from '@web/ui/battle-stat-window';
import type { SkillTooltipRow } from '@web/ui/skill';
import { formatLocale } from '@web/adapters/locale';
import type { BattleViewContext } from '../battle-view-context';

/**
 * 供角色資訊與技能提示顯示各階收益。機率依倍率由低到高排列。
 * 普攻提示可另外傳入已格式化的攻擊速度。
 */
export function buildOverflowRows(context: BattleViewContext,
  overflow: NonNullable<BattleSkillTooltipStats['overflow']>,
  locale: string,
  criticalLabel: string,
  attackSpeed?: string,
): SkillTooltipRow[] {
  return [
    { label: criticalLabel, value: formatCriticalYield(overflow.critChance, overflow.critMultiplier, locale) },
    ...(attackSpeed === undefined ? [] : [{ label: 'battle.stats.attackSpeed', value: attackSpeed }]),
    {
      label: 'battle.overflow.multicastYield',
      value: overflow.doubleChance === undefined
        ? context.translate.translate('battle.overflow.unavailable')
        : formatDoubleCastYield(overflow.doubleChance, locale),
    },
  ];
}


/** 直接格式化提示已計算的普攻總值，避免為隱藏的分項重算裝備。 */
export function attackSpeedTotalText(context: BattleViewContext, cooldownMs: number, multiplier: number): string {
  const locale = formatLocale(context.translate.locale(), 'interface');
  const value = context.translate.translate('battle.stats.attackSpeedValue', {
    aspd: aspdFromIntervalMs(cooldownMs),
    rate: attacksPerSecondFromIntervalMs(cooldownMs).toLocaleString(locale, { maximumFractionDigits: 1 }),
  });
  return formatAttackSpeedTotal(value, multiplier > 1 ? multiplier : undefined,
    (key, args) => context.translate.translate(key, args),
    amount => amount.toLocaleString(locale, { maximumFractionDigits: 2 }));
}

/** 把攻擊速度分項換成顯示文字（角色資訊視窗與普攻提示共用）。 */
export function attackSpeedRowView(context: BattleViewContext, breakdown: NonNullable<ReturnType<BattleSimulator['attackSpeedBreakdown']>>): BattleAttackSpeedRowView {
  const locale = formatLocale(context.translate.locale(), 'interface');
  // 每秒次數最多一位小數；普攻溢出倍率沿用既有數字格式（最多兩位小數）。
  const rate = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const multiplier = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const value = (aspd: number, attacksPerSecond: number) => context.translate.translate('battle.stats.attackSpeedValue', {
    aspd,
    rate: rate.format(attacksPerSecond),
  });
  const delta = (change: number) => (change > 0 ? '+' : change < 0 ? '−' : '') + Math.abs(change);
  const { row, baseAttacksPerSecond, attacksPerSecond, overflowDamageMultiplier } = breakdown;
  const total = value(row.total, attacksPerSecond);
  return {
    base: value(row.base, baseAttacksPerSecond),
    gear: delta(row.gear),
    gearNegative: row.gear < 0,
    run: delta(row.run),
    runNegative: row.run < 0,
    total: formatAttackSpeedTotal(total, overflowDamageMultiplier,
      (key, args) => context.translate.translate(key, args), (value) => multiplier.format(value)),
  };
}
