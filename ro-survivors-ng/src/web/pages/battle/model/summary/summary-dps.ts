import { type BattleSkillDamageEntry, getActiveSkillSpec } from '@game/stages';
import type { SummaryDpsView } from '@web/ui/pause-summary';

/** 由 `damageBySkill` 組裝結算畫面 DPS 摘要與總傷害。 */
export function buildSummaryDps(
  damageBySkill: readonly BattleSkillDamageEntry[],
  elapsedMs: number,
): { readonly dps: readonly SummaryDpsView[]; readonly totalDamage: number } {
  const totalDamage = damageBySkill.reduce((sum, entry) => sum + entry.totalDamage, 0);
  const timeSec = Math.max(1, elapsedMs / 1000);
  const dps: SummaryDpsView[] = damageBySkill.map((entry) => {
    const sinceSec = Math.max(0, timeSec - Math.max(0, entry.sinceSec));
    return {
      name: getActiveSkillSpec(entry.skillId)?.name ?? entry.skillId,
      damage: entry.totalDamage,
      dps: sinceSec > 0 ? entry.totalDamage / sinceSec : entry.totalDamage,
      ratio: totalDamage > 0 ? entry.totalDamage / totalDamage : 0,
    };
  });
  return { dps, totalDamage };
}
