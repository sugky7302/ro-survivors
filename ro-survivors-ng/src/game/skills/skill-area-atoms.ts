import type { SkillAtom } from './skill-programs.schema';
import { skillCastVolume } from './battle-skill-audio';
import type { AtomDamageSource, SkillAtomImpactHost, SkillAtomTask } from './skill-atom-types';
import { selectSkillConeAngle } from './skill-cone-targets';
import { createDamageNumberSeries, type SkillExecutionHost } from './skill-execution-host';

/** 範圍波次在施放時固定中心及倍率，在到期時取得各波目標。 */
export interface SkillAreaPlan {
  readonly x: number;
  readonly y: number;
  readonly waveBaseRadius: number;
  readonly hits: number;
  readonly scatterRadius?: number;
  readonly area?: number;
  readonly areaFactor: number;
}

/** 登記共用範圍波次。零延遲也由下一次排程推進。 */
export function scheduleAreaPulses(
  atom: Extract<SkillAtom, { type: 'AreaPulse' }>, area: SkillAreaPlan, source: AtomDamageSource,
  host: SkillExecutionHost, impacts: SkillAtomImpactHost, spec: {
    readonly id: string; readonly sound?: string; readonly tick?: number; readonly burstGap?: number;
    readonly grow?: number; readonly repeatHit?: number;
  },
): boolean {
  const { x, y, area: scatterArea, areaFactor, waveBaseRadius, hits } = area;
  const interval = area.scatterRadius === undefined ? undefined : spec.tick;
  const gapMs = Math.round((interval ?? spec.burstGap ?? 0.25) * 1000);
  const firstMs = interval === undefined ? 0 : Math.round((spec.burstGap ?? 0) * 1000);
  const series = hits > 1 ? createDamageNumberSeries(host, firstMs + (hits - 1) * gapMs) : undefined;
  const scatter = scatterArea === undefined ? undefined : { area: scatterArea, factor: areaFactor };
  const fx = atom.fx ?? `fx_${spec.id}`;
  const durationMs = atom.durationMs ?? 450;
  const firstSource = { ...source, fromX: x, fromY: y, series };
  const repeatScale = spec.repeatHit ?? 1;
  // 同次施放共用不變的傷害資料，各波只保存半徑與到期時間。
  const repeatSource = repeatScale === 1 ? firstSource : { ...firstSource, rawDamage: source.rawDamage * repeatScale };
  for (let wave = 0; wave < hits; wave++) {
    impacts.schedule(firstMs + wave * gapMs, {
      kind: 'areaHit', source: wave === 0 ? firstSource : repeatSource,
      radius: waveBaseRadius * (1 + (spec.grow ?? 0) * wave), fx, durationMs, scatter,
    });
  }
  host.emitSkillCast(spec.id, host.facingX, host.facingY, true);
  if (spec.sound) host.emitSfx(spec.sound, skillCastVolume(spec.sound, 0.45));
  return true;
}

/** 保留亂數乘算順序。每一波只選取落點範圍內當下可命中的目標。 */
export function hitAreaPulse(task: Extract<SkillAtomTask, { kind: 'areaHit' }>, host: SkillAtomImpactHost): void {
  let { fromX: x, fromY: y } = task.source;
  if (task.scatter !== undefined) {
    const angle = host.rng() * Math.PI * 2;
    const distance = Math.sqrt(host.rng()) * task.scatter.area * task.scatter.factor;
    x += Math.cos(angle) * distance;
    y += Math.sin(angle) * distance * 0.7;
  }
  host.emitFx(x, y, task.radius, task.fx, task.durationMs);
  host.damageArea(task.source, x, y, task.radius);
}

/** 登記箭雨及加勒納回音。首波立即命中，其他波次保留相同扇形方向。 */
export function scheduleConeVolleys(
  atom: Extract<SkillAtom, { type: 'ConeVolley' }>, source: AtomDamageSource,
  host: SkillExecutionHost, impacts: SkillAtomImpactHost, spec: { readonly range?: number; readonly sound?: string },
  volleys: number, areaFactor: number, rank: number,
): boolean {
  const radius = (spec.range ?? 300) * Math.sqrt(areaFactor);
  const { fromX: x, fromY: y } = source;
  const enemies = host.findEnemiesInRadius(x, y, radius).filter((enemy) => !enemy.dead);
  if (enemies.length === 0) return false;
  const halfAngle = Math.min(120, 60 * (1 + (areaFactor - 1) * 0.5)) * Math.PI / 360;
  const angle = selectSkillConeAngle(enemies, x, y, halfAngle, host.rng);
  const series = volleys > 1 || rank > 0
    ? createDamageNumberSeries(host, (volleys - 1) * atom.gapMs + (rank > 0 ? atom.echoMs : 0)) : undefined;
  const echo = rank > 0 ? { delayMs: atom.echoMs, scale: 0.2 + 0.02 * (rank - 1), fx: atom.echoFx } : undefined;
  for (let wave = 0; wave < volleys; wave++) {
    const task: Extract<SkillAtomTask, { kind: 'coneVolley' }> = {
      kind: 'coneVolley', source: { ...source, rawDamage: source.rawDamage * 0.9 ** wave, series },
      radius, angle, halfAngle, fx: atom.fx, sound: spec.sound, echo,
    };
    if (wave === 0) hitConeVolley(task, impacts);
    else impacts.schedule(wave * atom.gapMs, task);
  }
  host.emitSkillCast(source.skillId, Math.cos(angle), Math.sin(angle), !source.isBasic);
  return true;
}

/** 扇形命中先於自身特效及音效。命中後再登記本波回音。 */
export function hitConeVolley(task: Extract<SkillAtomTask, { kind: 'coneVolley' }>, host: SkillAtomImpactHost): void {
  const { source, radius, angle, halfAngle, fx, sound, echo } = task;
  const { fromX: x, fromY: y } = source;
  host.damageArea(source, x, y, radius, { cone: task });
  host.emitFx(x, y, radius, fx, 450,
    { x: x + Math.cos(angle) * radius, y: y + Math.sin(angle) * radius });
  if (sound) host.emitSfx(sound, skillCastVolume(sound, 0.4));
  if (echo) {
    host.schedule(echo.delayMs, {
      kind: 'coneEcho', radius: radius * 1.15, angle, halfAngle: Math.min(Math.PI / 3, halfAngle * 1.25),
      fx: echo.fx, source: { ...source, rawDamage: source.rawDamage * echo.scale,
        hitFlags: { ...source.hitFlags, knock: 0, slowTime: 1.5, slow: 0.5 } },
    });
  }
}

/** 加勒納回音先顯示自己的特效，再以原扇形中心結算。 */
export function hitConeEcho(task: Extract<SkillAtomTask, { kind: 'coneEcho' }>, host: SkillAtomImpactHost): void {
  const { source, radius, fx } = task;
  const { fromX: x, fromY: y } = source;
  host.emitFx(x, y, radius, fx, 450);
  host.damageArea(source, x, y, radius, { cone: task, part: 'Galerna' });
}
