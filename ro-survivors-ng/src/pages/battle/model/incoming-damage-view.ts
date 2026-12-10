import { getMonster } from '@entities/monster';
import type { IncomingDamageSource } from '@entities/run-session';
import type { SummaryIncomingDamageView } from '@widgets/pause-summary';
import { bossAttackLabelKey } from './bosses/label';
import { incomingDamageSourceKey, type IncomingDamageSummary } from './combat/incoming-damage-log';

const kindKeys = {
  melee: 'battle.incomingDamage.melee',
  ranged: 'battle.incomingDamage.ranged',
  boss: 'battle.incomingDamage.boss',
  explosion: 'battle.incomingDamage.explosion',
  meteor: 'battle.incomingDamage.meteor',
  hazard: 'battle.incomingDamage.hazard',
} as const;

/** 結算時用目前語系翻譯怪物、招式和狀態。資料未知時保留可辨認的識別碼。 */
function incomingDamageLabel(source: IncomingDamageSource, translate: (key: string) => string): string {
  if (source.kind === 'status') return translate(`battle.status.${source.statusId}.label`);
  const kind = source.kind === 'boss' && source.skillKey
    ? translate(bossAttackLabelKey(source.skillKey))
    : translate(kindKeys[source.kind]);
  if (!('monsterId' in source)) return kind;
  const name = translate(getMonster(source.monsterId)?.name ?? source.monsterId);
  return `${name} · ${kind}`;
}

/** 提供結算所需的排名、最後一擊及占本局已記錄傷害的比例。 */
export function buildIncomingDamageView(
  log: IncomingDamageSummary, translate: (key: string) => string,
): SummaryIncomingDamageView {
  const total = log.rows.reduce((sum, row) => sum + row.damage, 0);
  return {
    rows: log.rows.map(({ source, damage }) => ({
      id: incomingDamageSourceKey(source), label: incomingDamageLabel(source, translate),
      damage, ratio: total > 0 ? damage / total : 0,
    })),
    total,
    partial: log.partial,
    fatal: log.fatal && { label: incomingDamageLabel(log.fatal.source, translate), damage: log.fatal.damage },
  };
}
