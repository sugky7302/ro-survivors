import { lookupSecondJobCast } from './casts/registry';
import { SECOND_JOB_SKILLS, type ActiveSkillSpec, type SkillHitFlags } from '@entities/skill';
import type { RuntimeSkillSlot, SkillExecutionHost, SkillGroundCast } from './skill-execution-host';
import { skillCastVolume, skillHitVolume } from '../battle-skill-audio';

/** 執行單人出征版的二轉技能。火之獵殺每次施放只命中每名敵人一次。 */
export function executeSecondJobSkill(
  spec: ActiveSkillSpec, host: SkillExecutionHost, slot: RuntimeSkillSlot,
  rawDamage: number, hitFlags: SkillHitFlags, radius: number, durationFactor: number,
  groundCast?: SkillGroundCast,
): boolean {
  if (lookupSecondJobCast(slot.id) === 'endowQuake') {
    const data = SECOND_JOB_SKILLS.endowQuake;
    host.applyBuff(data.skill.id, data.weaponBonus, (spec.duration ?? 0) * durationFactor * 1000);
    host.emitSkillCast(slot.id, host.facingX, host.facingY, true);
    host.emitFx(host.playerX, host.playerY, 58, 'fx_endow_quake_cast', 500);
    host.emitSfx('ef_stonecurse', skillCastVolume('ef_stonecurse'), 2);
    return true;
  }

  const { x, y } = groundCast?.area ?? { x: host.playerX, y: host.playerY };
  const targets = host.findEnemiesInRadius(x, y, radius);
  if (!groundCast && targets.length === 0) return false;
  host.emitSkillCast(slot.id, host.facingX, host.facingY, true);
  host.emitFx(x, y, radius, 'fx_sightrasher', 500);
  host.emitFx(x, y, radius, 'fx_sightrasher_ring', 500);
  if (targets.length > 0 && spec.sound) host.emitSfx(spec.sound, skillHitVolume(spec.sound), 3);
  for (const target of targets) {
    host.dealDirectDamage({
      targetId: target.id, rawDamage, skillId: slot.id, isBasic: false,
      element: spec.element, hitFlags, fromX: x, fromY: y,
    });
  }
  return true;
}
