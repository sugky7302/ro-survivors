import { SECOND_JOB_SKILLS } from '../../second-job-skills.catalog';
import type { ActiveSkillSpec, SkillHitFlags } from '../../skill-specs.schema';
import { skillCastVolume, skillHitVolume } from '../../battle-skill-audio';
import type { SkillExecutionHost, SkillGroundCast } from '../../skill-execution-host';

/** 啟用地屬性附加。武器命中轉換和濺射由戰場命中管道負責。 */
export function castEndowQuake(
  spec: ActiveSkillSpec, host: SkillExecutionHost, skillId: string, durationFactor: number,
): boolean {
  const data = SECOND_JOB_SKILLS.endowQuake;
  host.applyBuff(data.skill.id, data.weaponBonus, (spec.duration ?? 0) * durationFactor * 1000);
  host.emitSkillCast(skillId, host.facingX, host.facingY, true);
  host.emitFx(host.playerX, host.playerY, 58, 'fx_endow_quake_cast', 500);
  host.emitSfx('ef_stonecurse', skillCastVolume('ef_stonecurse'), 2);
  return true;
}

/**
 * 靈能外套：沒有魔力資源，護盾量由 INT 與最大 HP 組成，再乘上持續時間成長（升級與裝備）。
 * 護盾不疊加，只取目前護盾與新護盾的較大值，直到被打破或下次施放。
 */
export function psiMantleShield(host: SkillExecutionHost, durationFactor: number): number {
  const { intFactor, maxHpFactor, minShield } = SECOND_JOB_SKILLS.psiMantle;
  const base = host.stats.int * intFactor + host.playerMaxHp * maxHpFactor;
  return Math.max(minShield, Math.round(base * durationFactor));
}

/** 在自己身上展開護盾。 */
export function castPsiMantle(
  _spec: ActiveSkillSpec, host: SkillExecutionHost, skillId: string, durationFactor: number,
): boolean {
  host.grantShield(psiMantleShield(host, durationFactor));
  host.emitSkillCast(skillId, host.facingX, host.facingY, true);
  host.emitFx(host.playerX, host.playerY, 70, 'fx_blessing', 600);
  host.emitSfx('ef_beginspell', skillCastVolume('ef_beginspell'));
  return true;
}

/** 火之獵殺沿用詠唱鎖定的落點，對每個有效目標各結算一次。 */
export function castSightrasher(
  spec: ActiveSkillSpec, host: SkillExecutionHost, skillId: string,
  rawDamage: number, hitFlags: SkillHitFlags, radius: number, groundCast?: SkillGroundCast,
): boolean {
  const { x, y } = groundCast?.area ?? { x: host.playerX, y: host.playerY };
  const targets = host.findEnemiesInRadius(x, y, radius);
  if (!groundCast && targets.length === 0) return false;
  host.emitSkillCast(skillId, host.facingX, host.facingY, true);
  host.emitFx(x, y, radius, 'fx_sightrasher', 500);
  host.emitFx(x, y, radius, 'fx_sightrasher_ring', 500);
  if (targets.length > 0 && spec.sound) host.emitSfx(spec.sound, skillHitVolume(spec.sound), 3);
  for (const target of targets) {
    host.dealDirectDamage({
      targetId: target.id, rawDamage, skillId, isBasic: false,
      element: spec.element, hitFlags, fromX: x, fromY: y,
    });
  }
  return true;
}
