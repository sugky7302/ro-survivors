import type { ActiveSkillSpec } from './skill-specs.schema';
import type { SkillAtom } from './skill-programs.schema';
import { skillCastVolume } from './battle-skill-audio';
import type { AtomDamageSource, SkillAtomImpactHost, SkillAtomTask } from './skill-atom-types';
import type { SkillExecutionHost } from './skill-execution-host';

/** 單體和濺射共用選目標、近戰回饋及固定命中位置。 */
export interface DirectStrikePlan {
  readonly targets: number;
  readonly reach: number;
  readonly conePct: number;
  readonly splashRadius: number;
  readonly splashPct: number;
  readonly feedbackDelayMs: number;
}

/** 立即命中。近戰的特效、受擊動作與音效依原規則延後呈現。 */
export function strikeTargets(
  atom: Extract<SkillAtom, { type: 'DirectStrike' }>, plan: DirectStrikePlan, source: AtomDamageSource,
  host: SkillExecutionHost, impacts: SkillAtomImpactHost, spec: ActiveSkillSpec,
): boolean {
  const targets = host.findNearestEnemies(plan.targets, plan.reach);
  const primary = targets[0];
  if (!primary) return false;
  const { fromX, fromY } = source;
  const dx = primary.x - fromX;
  const dy = primary.y - fromY;
  const length = Math.hypot(dx, dy) || 1;
  host.emitSkillCast(source.skillId, dx / length, dy / length, !source.isBasic);
  if (spec.sound) host.emitSfx(spec.sound, skillCastVolume(spec.sound, 0.45));

  const hit = { targetId: primary.id, rawDamage: source.rawDamage,
    skillId: source.skillId, isBasic: source.isBasic, element: source.element, hitFlags: source.hitFlags,
    feedbackDelayMs: plan.feedbackDelayMs, fromX, fromY, skillAtom: true as const };
  const cleave = source.isBasic && host.derived.ext['basicCleave'] === 1;
  const extras = cleave || plan.conePct > 0 || plan.splashRadius > 0 ? new Set(targets.map(({ id }) => id)) : undefined;
  const fx = { kind: 'showFx', x: primary.x, y: primary.y, radius: 44,
    fx: atom.fx ?? `fx_${spec.id}`, durationMs: atom.fxDurationMs ?? 320 } as const;
  for (const target of targets) {
    host.dealDirectDamage({ ...hit, targetId: target.id,
      rawDamage: cleave && target === primary ? source.rawDamage * 1.6 : source.rawDamage });
    if (!host.meleeContact?.gunpowderBash) {
      if (host.meleeContact && plan.feedbackDelayMs === 0) host.emitFx(fx.x, fx.y, fx.radius, fx.fx, fx.durationMs);
      else showStrikeFx(fx, plan.feedbackDelayMs, impacts);
    }
    if (cleave ? target === primary : plan.conePct > 0) {
      for (const extra of host.findEnemiesInRadius(fromX, fromY, plan.reach)) {
        if (extras?.has(extra.id)) continue;
        if (cleave && (extra.x - fromX) * dx + (extra.y - fromY) * dy <= 0) continue;
        host.dealDirectDamage({ ...hit, targetId: extra.id, rawDamage: source.rawDamage * (cleave ? 1 : plan.conePct) });
      }
    }
    if (plan.splashRadius > 0) {
      for (const extra of host.findEnemiesInRadius(primary.x, primary.y, plan.splashRadius)) {
        if (extras?.has(extra.id)) continue;
        host.dealDirectDamage({ ...hit, targetId: extra.id, rawDamage: source.rawDamage * plan.splashPct,
          fromX: primary.x, fromY: primary.y });
      }
    }
  }
  return true;
}

/** 保留施放時記下的特效座標，不受之後移動影響。 */
function showStrikeFx(
  task: Extract<SkillAtomTask, { kind: 'showFx' }>, delay: number, host: SkillAtomImpactHost,
): void {
  if (delay > 0) host.schedule(delay, task);
  else host.emitFx(task.x, task.y, task.radius, task.fx, task.durationMs);
}

/** 環繞區域在施放時固定半徑、速度與脈衝數。 */
export interface SkillOrbitPlan {
  readonly count: number;
  readonly radius: number;
  readonly hitRadius: number;
  readonly durationMs: number;
  readonly tickMs: number;
  readonly speed: number;
}

/** 按固定順序建立環繞區域，由戰鬥模擬器每步推進。 */
export function spawnSkillOrbits(
  atom: Extract<SkillAtom, { type: 'Orbit' }>, plan: SkillOrbitPlan,
  source: AtomDamageSource, host: SkillExecutionHost, spec: ActiveSkillSpec,
): boolean {
  for (let index = 0; index < plan.count; index++) {
    const angle = index / plan.count * Math.PI * 2;
    host.spawnZone({
      skillId: spec.id, kind: 'orbit',
      x: host.playerX + Math.cos(angle) * plan.radius, y: host.playerY + Math.sin(angle) * plan.radius,
      radius: plan.hitRadius, ttlMs: plan.durationMs, tickMs: plan.tickMs, rawDamagePerTick: source.rawDamage,
      element: spec.element, fx: atom.fx ?? `fx_${spec.id}`, hitFlags: source.hitFlags,
      orbitAngle: angle, orbitRadius: plan.radius, orbitSpeed: plan.speed,
    });
  }
  host.emitSkillCast(spec.id, host.facingX, host.facingY, true);
  if (spec.sound) host.emitSfx(spec.sound, skillCastVolume(spec.sound, 0.45), undefined);
  return true;
}
