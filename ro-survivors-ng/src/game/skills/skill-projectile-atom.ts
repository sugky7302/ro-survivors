import type { ActiveSkillSpec, SkillHitFlags } from './skill-specs.schema';
import { skillCastVolume } from './battle-skill-audio';
import type { SkillAtomImpactHost } from './skill-atom-types';
import type { SkillExecutionHost, SkillPoint } from './skill-execution-host';

/** 本次射擊已算好的牌卡、武器及技能曲線輸入。 */
export interface ProjectileVolleyCast {
  readonly host: SkillExecutionHost;
  readonly impacts: SkillAtomImpactHost;
  readonly spec: ActiveSkillSpec;
  readonly isBasic: boolean;
  readonly rawDamage: number;
  readonly hitFlags: SkillHitFlags;
  readonly aimOverride?: SkillPoint;
  readonly reach: number;
  readonly radius?: number;
  readonly basePierce: number;
  readonly pierceBonus: number;
  readonly targetsBonus: number;
  readonly speedBonus: number;
  readonly durationFactor: number;
  readonly areaFactor: number;
  readonly nativeCount: number;
  readonly totalCount: number;
  readonly staggerMs: number;
}

/** 依目標及每發順序登記投射物。延後的投射物保留施放位置與當下的命中條件。 */
export function emitProjectileVolley(cast: ProjectileVolleyCast, fx = `fx_${cast.spec.id}`): boolean {
  const { host, spec, reach, aimOverride, totalCount } = cast;
  const target = host.findNearestEnemy(reach);
  if (!target && !aimOverride) return false;
  const multiTarget = host.projectileTargetsRules === true ? Math.max(1, 1 + cast.targetsBonus) : 1;
  const targets = !aimOverride && multiTarget > 1 ? host.findNearestEnemies(multiTarget, reach) : undefined;
  if (targets?.length === 0) return false;

  const dirX = aimOverride ? aimOverride.x : target ? target.x - host.playerX : host.aimX;
  const dirY = aimOverride ? aimOverride.y : target ? target.y - host.playerY : host.aimY;
  const angle = Math.atan2(dirY, dirX);
  const speed = (spec.speed ?? 480) * host.stats.projSpeedMult * (1 + cast.speedBonus);
  const life = (spec.life ?? Math.max(0.45, reach / Math.max(120, speed))) * cast.durationFactor;
  const spread = spec.spread ?? (totalCount > 1 ? 0.16 : 0);
  const extraPierce = host.rng() < host.stats.pierceChance + cast.pierceBonus + (host.readBuff?.('trueSightPierce') ?? 0) ? 1 : 0;
  const pierce = cast.basePierce + extraPierce + (host.projectileTargetsRules === true ? 0 : cast.targetsBonus);
  const radius = (cast.radius ?? 18) * host.stats.areaMult * cast.areaFactor;
  const rawDamage = cast.rawDamage * (cast.nativeCount / totalCount);
  const ttlMs = Math.round(life * 1000);
  const context = host.skillHitContext;
  for (let index = 0; index < (targets?.length ?? 1); index++) {
    const aim = targets?.[index];
    const baseAngle = aim ? Math.atan2(aim.y - host.playerY, aim.x - host.playerX) : angle;
    for (let shot = 0; shot < totalCount; shot++) {
      const offset = totalCount === 1 ? 0 : (shot - (totalCount - 1) / 2) * spread;
      const direction = baseAngle + offset;
      const projectile: Parameters<SkillExecutionHost['spawnProjectile']>[0] & {
        hitContext?: SkillExecutionHost['skillHitContext'];
      } = {
        skillAtom: true as const, skillId: spec.id, isBasic: cast.isBasic, x: host.playerX, y: host.playerY,
        vx: Math.cos(direction) * speed, vy: Math.sin(direction) * speed, radius, ttlMs, pierce, rawDamage,
        element: spec.element, fx, hitFlags: cast.hitFlags,
        ...(shot >= cast.nativeCount && { hitContext: { suppressEquipmentProcs: true as const } }),
      };
      const delay = shot * cast.staggerMs;
      if (delay <= 0) {
        host.spawnProjectile(projectile);
      } else {
        if (context && (context.copy || context.extraEcho || cast.isBasic)) {
          projectile.hitContext = { ...projectile.hitContext, ...context };
        }
        cast.impacts.schedule(delay, { kind: 'projectile', projectile });
      }
    }
  }
  host.emitSkillCast(spec.id, Math.cos(angle), Math.sin(angle), !cast.isBasic);
  if (spec.sound) host.emitSfx(spec.sound, skillCastVolume(spec.sound, 0.4));
  return true;
}
