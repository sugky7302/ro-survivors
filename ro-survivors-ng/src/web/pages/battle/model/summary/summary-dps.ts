import { type BattleSkillDamageEntry, getActiveSkillSpec } from '@game/stages';
import { displayBattleDps } from '@web/ui/dps-meter';
import type { SummaryDpsView } from '@web/ui/pause-summary';

/** 由 `damageBySkill` 組裝結算畫面 DPS 摘要與總傷害。 */
export function buildSummaryDps(
  damageBySkill: readonly BattleSkillDamageEntry[],
  elapsedMs: number,
): { readonly dps: readonly SummaryDpsView[]; readonly totalDamage: number } {
  const totalDamage = damageBySkill.reduce((sum, entry) => sum + entry.totalDamage, 0);
  const dps: SummaryDpsView[] = damageBySkill.map((entry) => ({
    name: entry.skillId === 'roomCounter' ? 'battle.rooms.counterDamage'
      : getActiveSkillSpec(entry.skillId)?.name ?? entry.skillId,
    damage: entry.totalDamage,
    dps: displayBattleDps(entry.totalDamage, elapsedMs / 1000),
    ratio: totalDamage > 0 ? entry.totalDamage / totalDamage : 0,
  }));
  return { dps, totalDamage };
}
