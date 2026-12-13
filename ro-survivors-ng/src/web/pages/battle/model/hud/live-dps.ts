import { type BattleSkillDamageEntry, getActiveSkillSpec } from '@game/stages';
import { buildDpsViewFromEntries, type DpsView } from '@web/ui/dps-meter';

/** 由 getState() 的 damageLog 建立 dps-meter view（原作 buildDpsViewFromEntries，含 elapsedSec、maxHit、sinceSec）。 */
export function buildDpsView(entries: readonly BattleSkillDamageEntry[], elapsedSec: number): DpsView {
  return buildDpsViewFromEntries(
    entries.map((entry) => ({
      skillKey: getActiveSkillSpec(entry.skillId)?.name ?? entry.skillId,
      damage: entry.totalDamage,
      sinceSec: entry.sinceSec,
      maxHit: entry.maxHit,
    })),
    elapsedSec,
  );
}
