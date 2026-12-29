import type { BattleStatRowView, BattleStatWindowView } from '@web/ui/battle-stat-window';
import { getActiveSkillSpec } from '@game/stages';
import { getJob } from '@game/jobs';
import { formatLocale } from '@web/adapters/locale';
import { buildOverflowRows, attackSpeedRowView } from './attack-speed';
import type { BattleViewContext } from '../battle-view-context';

/**
 * 向模擬器索取四欄分項並轉成視窗資料。
 * 傷害來源保留乘算項目，技能時間以秒顯示。
 */
export function buildStatView(context: BattleViewContext): BattleStatWindowView | null {
  const state = context.state;
  const simulator = context.simulator;
  if (!state || !simulator) return null;
  const sample = simulator.statWindowBreakdown();
  const locale = formatLocale(context.translate.locale(), 'interface');
  const percent = new Intl.NumberFormat(locale, {
    style: 'percent', maximumFractionDigits: 2, signDisplay: 'exceptZero',
  });
  const seconds = new Intl.NumberFormat(locale, { minimumFractionDigits: 3, maximumFractionDigits: 3 });
  const damage = sample.damage;
  const sources = (['gear', 'cards', 'talents', 'items', 'passives'] as const)
    .filter(key => Math.abs(damage[key]) >= 0.00005)
    .map(key => ({ label: context.label('battle.stats.damageSources.' + key), value: percent.format(damage[key]) }));
  if (damage.refine) sources.push({
    label: context.label('battle.stats.damageSources.refine'), value: percent.format(damage.refine),
  });
  sources.push({
    label: context.label('battle.stats.damageSources.level', {
      rate: percent.format(damage.levelRate), count: damage.levelSteps,
    }),
    value: percent.format(damage.levelFactor - 1),
  });
  if (damage.beforeTower > 0 && damage.total !== damage.beforeTower) sources.push({
    label: context.label('battle.stats.damageSources.tower'), value: percent.format(damage.total / damage.beforeTower - 1),
  });
  sources.push({ label: context.label('battle.stats.damageSources.total'), value: percent.format(damage.total - 1) });
  const rows = sample.rows.map<BattleStatRowView>((row) => ({
    key: row.key, base: row.base, gear: row.gear, run: row.run, total: row.total, unit: row.unit,
  }));
  const basic = state.player.skills.find((slot) => slot.isBasic);
  const overflow = state.overflowRules && basic ? simulator.getSkillTooltipStats(basic.id)?.overflow : undefined;
  const job = getJob(state.player.promotionId ?? state.player.jobId);
  const attackSpeed = sample.speed && attackSpeedRowView(context, sample.speed);
  return {
    rows, damageSources: sources,
    timings: sample.timings.map(({ id, castMs, actionMs, cooldownMs }) => ({
      id, name: getActiveSkillSpec(id)?.name ?? id,
      seconds: [castMs, actionMs, cooldownMs].map(ms => seconds.format(ms / 1000)),
    })),
    ...(attackSpeed && { attackSpeed }),
    ...(overflow && { metrics: buildOverflowRows(context,
      overflow, formatLocale(context.translate.locale(), 'interface'), 'battle.overflow.basicCritical',
    ) }),
    characterName: state.player.name,
    jobLabel: state.firstRun?.novice ? context.label('global.trial.novice') : job ? context.translate.t(job.statWindowNameKey) : state.player.jobId,
    level: state.player.level,
  };
}
