import type { BattleSimulator, BattleSkillTooltipStats } from '@game/stages';
import {
  formatAttackSpeedTotal, formatCriticalYield, formatDoubleCastYield, type BattleAttackSpeedRowView,
} from '@web/ui/battle-stat-window';
import type { SkillTooltipRow } from '@web/ui/skill';
import { formatLocale } from '@web/adapters/locale';
import type { BattleViewContext } from '../battle-view-context';

/**
 * 供角色資訊與技能提示顯示各階收益。機率依倍率由低到高排列。
 */
export function buildOverflowRows(context: BattleViewContext,
  overflow: NonNullable<BattleSkillTooltipStats['overflow']>,
  locale: string,
  criticalLabel: string,
): SkillTooltipRow[] {
  return [
    { label: criticalLabel, value: formatCriticalYield(overflow.critChance, overflow.critMultiplier, locale) },
    {
      label: 'battle.overflow.multicastYield',
      value: overflow.doubleChance === undefined
        ? context.translate.translate('battle.overflow.unavailable')
        : formatDoubleCastYield(overflow.doubleChance, locale),
    },
  ];
}

/** 把攻擊速度分項換成顯示文字供角色資訊視窗使用。 */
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
