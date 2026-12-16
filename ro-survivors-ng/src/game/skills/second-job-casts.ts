import { lookupSecondJobCast } from './casts/registry';
import type { ActiveSkillSpec, SkillHitFlags } from './skill-specs.schema';
import type { RuntimeSkillSlot, SkillExecutionHost, SkillGroundCast } from './skill-execution-host';
import { castEndowQuake, castPsiMantle, castSightrasher } from './casts/mage';

/** 執行單人出征版的二轉技能。火之獵殺每次施放只命中每名敵人一次。 */
export function executeSecondJobSkill(
  spec: ActiveSkillSpec, host: SkillExecutionHost, slot: RuntimeSkillSlot,
  rawDamage: number, hitFlags: SkillHitFlags, radius: number, durationFactor: number,
  groundCast?: SkillGroundCast,
): boolean {
  if (lookupSecondJobCast(slot.id) === 'endowQuake') {
    return castEndowQuake(spec, host, slot.id, durationFactor);
  }
  if (lookupSecondJobCast(slot.id) === 'psiMantle') {
    return castPsiMantle(spec, host, slot.id, durationFactor);
  }
  return castSightrasher(spec, host, slot.id, rawDamage, hitFlags, radius, groundCast);
}
