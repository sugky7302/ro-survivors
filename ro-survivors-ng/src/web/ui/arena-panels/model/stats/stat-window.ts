import type { BattleSimulator } from '@game/stages';
import type { BattleAttackSpeedRowView, BattleStatRowView, BattleStatWindowView } from '@web/ui/battle-stat-window';
import { getJob } from '@game/jobs';
import { formatLocale } from '@web/adapters/locale';
import { buildOverflowRows, attackSpeedRowView } from './attack-speed';
import type { BattleViewContext } from '../battle-view-context';

/**
 * 向模擬器索取四欄分項並轉成視窗資料。
 * 數值全部來自戰鬥實際使用的結算結果，這裡只做整數與百分比換算。
 */
export function buildStatView(context: BattleViewContext): BattleStatWindowView | null {
  const state = context.state;
  const simulator = context.simulator;
  if (!state || !simulator) return null;
  const rows = simulator.statBreakdown().map<BattleStatRowView>((row) => ({
    key: row.key, base: row.base, gear: row.gear, run: row.run, total: row.total, unit: row.unit,
  }));
  const basic = state.player.skills.find((slot) => slot.isBasic);
  const overflow = state.overflowRules && basic ? simulator.getSkillTooltipStats(basic.id)?.overflow : undefined;
  const job = getJob(state.player.promotionId ?? state.player.jobId);
  const attackSpeed = buildAttackSpeedRow(context, simulator);
  return {
    rows,
    ...(attackSpeed && { attackSpeed }),
    ...(overflow && { metrics: buildOverflowRows(context,
      overflow, formatLocale(context.translate.locale(), 'interface'), 'battle.overflow.basicCritical',
    ) }),
    characterName: state.player.name,
    jobLabel: job ? context.translate.t(job.statWindowNameKey) : state.player.jobId,
    level: state.player.level,
  };
}

/**
 * 組出攻擊速度（ASPD）四欄顯示值。
 *
 * 總計與角色自帶顯示「ASPD（每秒次數）」，裝備與局內欄顯示 ASPD 差值；
 * 差值由各階段的實際普攻間隔換算，四捨五入誤差留在局內欄。
 */
function buildAttackSpeedRow(context: BattleViewContext, simulator: Pick<BattleSimulator, 'attackSpeedBreakdown'>): BattleAttackSpeedRowView | null {
  const breakdown = simulator.attackSpeedBreakdown();
  if (!breakdown) return null;
  return attackSpeedRowView(context, breakdown);
}
