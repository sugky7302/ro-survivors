import { inSkillCone, selectSkillConeAngle } from '../../skill-cone-targets';
import type { ActiveSkillSpec, SkillHitFlags } from '../../skill-specs.schema';
import { skillCastVolume } from '../../battle-skill-audio';
import { fireDeityLine } from '../../skill-deity-effects';
import {
  createDamageNumberSeries,
  type RuntimeSkillSlot,
  type SkillExecutionHost,
  type SkillHitContext,
  type SkillTargetRef,
} from '../../skill-execution-host';
import { type computeEffectiveSkillMod, effectiveProjectileCounts } from '../../skill-modifiers';

/** 原作 Arrow Shower 的齊射以玩家位置為起點，並讓每波傷害依序衰減。 */
export function executeArrowShower(
  slot: RuntimeSkillSlot,
  spec: ActiveSkillSpec,
  host: SkillExecutionHost,
  rawDamage: number,
  hitFlags: SkillHitFlags,
  volleys: number,
  areaFactor: number,
): boolean {
  const range = (spec.range ?? 300) * Math.sqrt(areaFactor);
  const x = host.playerX;
  const y = host.playerY;
  const enemies = host.findEnemiesInRadius(x, y, range).filter((enemy) => !enemy.dead);
  if (enemies.length === 0) return false;

  const halfAngle = Math.min(120, 60 * (1 + (areaFactor - 1) * 0.5)) * Math.PI / 360;
  const angle = selectSkillConeAngle(enemies, x, y, halfAngle, host.rng);
  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);

  const rank = host.deityRank?.(spec.id) ?? 0;
  const numberSeries = volleys > 1 || rank > 0
    ? createDamageNumberSeries(host, (volleys - 1) * 160 + (rank > 0 ? 120 : 0))
    : undefined;
  /** 依本次齊射方向命中扇形內的存活敵人。 */
  const hitCone = (reach: number, spread: number, damage: number, flags: SkillHitFlags, part?: string): void => {
    for (const enemy of host.findEnemiesInRadius(x, y, reach)) {
      if (enemy.dead || !inSkillCone(x, y, enemy.x, enemy.y, angle, spread)) continue;
      host.dealDirectDamage({
        targetId: enemy.id, rawDamage: damage, skillId: spec.id, part, isBasic: slot.isBasic,
        ...(numberSeries && { numberSeries }),
        element: spec.element, hitFlags: flags, fromX: x, fromY: y,
      });
    }
  };
  for (let i = 0; i < volleys; i++) {
    /** 依波次套用遞減係數，再排入神祇回音。 */
    const fireVolley = (): void => {
      const damage = rawDamage * 0.9 ** i;
      hitCone(range, halfAngle, damage, hitFlags);
      host.emitFx(x, y, range, 'fx_arrow_shower', 450, { x: x + dirX * range, y: y + dirY * range });
      if (spec.sound) host.emitSfx(spec.sound, skillCastVolume(spec.sound, 0.4));
      if (rank > 0) {
        // Galerna @2981576、f9 @2985583：Rk=1.15，S7=.12，Lk=1.5。
        host.scheduleAction(120, () => {
          const echoRange = range * 1.15;
          host.emitFx(x, y, echoRange, 'fx_galerna', 450);
          hitCone(echoRange, Math.min(Math.PI / 3, halfAngle * 1.25),
            damage * (0.2 + 0.02 * (rank - 1)), { ...hitFlags, knock: 0, slowTime: 1.5, slow: 0.5 }, 'Galerna');
        });
      }
    };
    if (i === 0) fireVolley();
    else host.scheduleAction(i * 160, fireVolley);
  }

  host.emitSkillCast(spec.id, dirX, dirY, !slot.isBasic);
  return true;
}

/** 依原作 c8 逐發確認落點；目標離開發射時的落點超過 60 單位便落空。 */
export function executeDoubleStrafe(
  host: SkillExecutionHost, slot: RuntimeSkillSlot, spec: ActiveSkillSpec,
  eff: ReturnType<typeof computeEffectiveSkillMod>, reach: number, rawDamage: number,
  hitFlags: SkillHitFlags, deityRank: number, targetOverride?: SkillTargetRef,
): boolean {
  const targets = targetOverride ? [targetOverride] : host.findNearestEnemies(Math.max(1, 1 + eff.targetsBonus), reach);
  const first = targets[0];
  if (!first) return false;
  const angle = Math.atan2(first.y - host.playerY, first.x - host.playerX);
  host.emitSkillCast(spec.id, Math.cos(angle), Math.sin(angle), !slot.isBasic);
  const flightMs = 130 / Math.max(0.01, host.stats.projSpeedMult * (1 + eff.speedBonus));
  if (deityRank > 0) {
    fireSharpStrafe(host, targets, rawDamage, hitFlags, flightMs);
    return true;
  }

  const counts = effectiveProjectileCounts(spec, host.stats, eff);
  const damage = rawDamage * (counts.native / counts.total);
  const series = counts.total > 1 ? createDamageNumberSeries(host, (counts.total - 1) * 50 + flightMs) : undefined;
  const numberSeries = series && host.deadTargetMultiHitRules ? { ...series, echoesOnDeadTarget: true as const } : series;
  const tracked = numberSeries?.echoesOnDeadTarget ? targets.map((target) => host.trackEnemy?.(target.id)) : [];
  for (let index = 0; index < counts.total; index++) {
    /** 在發射時更新落點與目標參照。 */
    const launch = () => {
      const origin = host.readPlayerPosition?.() ?? { x: host.playerX, y: host.playerY };
      const hitContext: SkillHitContext | undefined = index >= counts.native ? { suppressEquipmentProcs: true } : undefined;
      const aimed = new Set<number>();
      for (const [targetIndex, target] of targets.entries()) {
        const current = host.findEnemyById ? host.findEnemyById(target.id) : target;
        const lastPosition = tracked[targetIndex]?.();
        const aim = current ?? (numberSeries?.echoesOnDeadTarget
          ? lastPosition?.dead ? lastPosition : undefined
          : host.findNearestEnemies(targets.length, reach).find((enemy) => !aimed.has(enemy.id)));
        if (!aim || aimed.has(aim.id)) continue;
        aimed.add(aim.id);
        const fx = (index + targetIndex) % 2 === 0 ? 'fx_double_strafe_left' : 'fx_double_strafe_right';
        host.emitFx(origin.x, origin.y, 0, fx, flightMs, aim);
        host.scheduleAction(flightMs, () => {
          const hit = host.findEnemyById ? host.findEnemyById(aim.id) : aim;
          if (!hit) {
            if (numberSeries?.echoesOnDeadTarget && tracked[targetIndex]?.().dead) {
              host.echoDamageNumber?.(numberSeries, aim.id);
            }
            return;
          }
          if (Math.hypot(hit.x - aim.x, hit.y - aim.y) > 60) return;
          host.dealDirectDamage({
            targetId: hit.id, rawDamage: damage, skillId: spec.id, isBasic: slot.isBasic,
            ...(numberSeries && { numberSeries }),
            element: spec.element, hitFlags, hitContext, fromX: origin.x, fromY: origin.y,
          });
        });
      }
    };
    if (index === 0) launch();
    else host.scheduleAction(index * 50, launch);
  }
  return true;
}

/** @2980726：雙重射擊第二發改由致命射擊取代。 */
function fireSharpStrafe(
  host: SkillExecutionHost,
  targets: readonly SkillTargetRef[],
  damage: number,
  hitFlags: SkillHitFlags,
  flightMs: number,
): void {
  const origin = { x: host.playerX, y: host.playerY };
  const reach = targets.reduce((max, target) => Math.max(max, Math.hypot(target.x - origin.x, target.y - origin.y)), 0);
  const numberSeries = createDamageNumberSeries(host, Math.max(flightMs, 50 + (reach + 360) / 2.6));
  for (const [index, target] of targets.entries()) {
    host.emitFx(origin.x, origin.y, 0, index % 2 ? 'fx_double_strafe_right' : 'fx_double_strafe_left', flightMs, target);
    host.scheduleAction(flightMs, () => host.dealDirectDamage({
      targetId: target.id, skillId: 'double_strafe', rawDamage: damage,
      numberSeries,
      isBasic: false, element: 'neutral', hitFlags, fromX: origin.x, fromY: origin.y,
    }));
  }
  host.scheduleAction(50, () => {
    const start = host.readPlayerPosition?.() ?? origin;
    for (const target of targets) {
      const angle = Math.atan2(target.y - start.y, target.x - start.x);
      fireDeityLine(host, { ...start, skillId: 'double_strafe', element: 'neutral',
        rawDamage: damage * 0.6, hitFlags, numberSeries }, { x: Math.cos(angle), y: Math.sin(angle) },
      Math.hypot(target.x - start.x, target.y - start.y) + 360, 'Sharp Shooting');
    }
  });
}
