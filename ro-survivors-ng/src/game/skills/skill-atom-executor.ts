import type { AtomDamageSource, BoltAtom, SkillAtomImpactHost, SkillAtomTask } from './skill-atom-types';
import { deityScale } from './deity-values.constants';
import { skillPrimaryCount } from './skill-tooltip-stats';
import type { ActiveSkillSpec, SkillHitFlags } from './skill-specs.schema';
import type { SkillAtom, SkillProgram } from './skill-programs.schema';
import { runActionNode } from '@engine';
import { skillCastVolume } from './battle-skill-audio';
import type { SkillHitGroup } from './skill-host-values';
import { spawnSkillOrbits, strikeTargets, type DirectStrikePlan, type SkillOrbitPlan } from './skill-strike-atoms';
import { emitProjectileVolley, type ProjectileVolleyCast } from './skill-projectile-atom';
import { elementBoltTargetDelay, findBoltFallback, findNearestBoltReplacement } from './skill-bolt-targets';
import { createDamageNumberSeries, type RuntimeSkillSlot, type SkillExecutionHost, type SkillTargetRef } from './skill-execution-host';

import { hitAreaPulse, hitConeEcho, hitConeVolley, scheduleAreaPulses, scheduleConeVolleys, type SkillAreaPlan } from './skill-area-atoms';

/** 由現有技能曲線及修飾計算得出的一次施放參數。 */
export interface SkillAtomCast {
  readonly spec: ActiveSkillSpec;
  readonly slot: RuntimeSkillSlot;
  readonly host: SkillExecutionHost;
  readonly impacts: SkillAtomImpactHost;
  readonly rawDamage: number;
  readonly hitFlags: SkillHitFlags;
  readonly area?: SkillAreaPlan | null;
  readonly coneVolleys: number;
  readonly areaFactor: number;
  readonly durationFactor: number;
  readonly damageFactor: number;
  readonly deityRank: number;
  readonly countBonus: number;
  /** 可加到多目標技能選敵數的獨立加成，已依本局版本決定。 */
  readonly multiTargetBonus: number;
  readonly reach: number;
  readonly burst: number;
  readonly targetOverride?: SkillTargetRef;
  readonly projectile?: ProjectileVolleyCast;
  readonly direct?: DirectStrikePlan;
  readonly orbit?: SkillOrbitPlan;
  readonly blessingDamage: number;
  readonly blessHaste: number;
}

/** 回傳能交給既有傷害流程的來源，浮字序列在同一次施放內共用。 */
function damageSource(cast: SkillAtomCast, series?: SkillHitGroup): AtomDamageSource {
  return { skillId: cast.slot.id, element: cast.spec.element, rawDamage: cast.rawDamage, isBasic: cast.slot.isBasic,
    hitFlags: cast.hitFlags, fromX: cast.host.playerX, fromY: cast.host.playerY, series };
}

/** 只讓新遷移的範圍原子採用舊共用原型已有的回音命中來源。 */
function areaDamageSource(cast: SkillAtomCast): AtomDamageSource {
  const hitContext = cast.host.skillHitContext;
  return { ...damageSource(cast), hitContext: hitContext?.extraEcho || cast.slot.isBasic ? hitContext : undefined };
}

/** 按目標外層、發數內層的次序登記發射。元素箭各目標的偏移沿用原序號。 */
function emitStrikes(atom: BoltAtom, cast: SkillAtomCast): boolean {
  const { host, spec, slot, impacts, burst, reach, targetOverride } = cast;
  const extra = spec.id === 'soul_strike' && host.deityCombatRules !== false ? host.takeSoulCharge?.() ?? 0 : 0;
  const total = skillPrimaryCount(spec, cast.countBonus + cast.multiTargetBonus) + extra;
  const targets = targetOverride ? [targetOverride] : atom.target === 'random'
    ? host.findRandomEnemies(total, reach) : host.findNearestEnemies(total, reach);
  const first = targets[0];
  if (!first) return false;
  const last = targets[targets.length - 1]!;
  const flightEnd = atom.flightMs + (burst - 1) * atom.gapMs + (atom.fallback
    ? elementBoltTargetDelay(slot.casts, last.id, targets.length - 1, targets.length) : 0);
  const source = damageSource(cast, burst > 1 ? createDamageNumberSeries(host, flightEnd) : undefined);
  const dx = first.x - host.playerX;
  const dy = first.y - host.playerY;
  const length = Math.hypot(dx, dy) || 1;
  host.emitSkillCast(slot.id, dx / length, dy / length, true);
  if (!atom.launchSounds && spec.sound) host.emitSfx(spec.sound, skillCastVolume(spec.sound, 0.45));
  for (let index = 0; index < targets.length; index++) {
    const target = targets[index]!;
    const offset = atom.fallback ? elementBoltTargetDelay(slot.casts, target.id, index, targets.length) : 0;
    for (let shot = 0; shot < burst; shot++) {
      const delay = offset + shot * atom.gapMs;
      const task: SkillAtomTask = { kind: 'launch', atom, source, target, reach,
        enabledFallback: !!atom.fallback && !!host.deadTargetMultiHitRules,
        firstInGroup: shot === 0, soundIndex: slot.casts + index * burst + shot };
      if (delay > 0) impacts.schedule(delay, task);
      else runSkillAtomTask(task, impacts);
    }
  }
  return true;
}

/** 發射時處理預留及備援，並把落地判定登記為另一個可儲存的動作。 */
function launch(task: Extract<SkillAtomTask, { kind: 'launch' }>, host: SkillAtomImpactHost): void {
  const { atom, source } = task;
  const current = host.findEnemyById(task.target.id);
  let aim = current ?? undefined;
  if (atom.fallback && task.enabledFallback) {
    const point = current ?? host.trackedEnemy(task.target.id) ?? task.target;
    if (!current || (point.incomingBoltDamage ?? 0) >= point.hp) {
      aim = findNearestBoltReplacement(host, point, atom.fallback.launchRange, true)
        ?? (task.firstInGroup ? point : undefined);
    }
  } else if (atom.fallback && !aim) {
    aim = findBoltFallback(host, task.target, atom.fallback.launchRange, task.reach, source.fromX, source.fromY);
  }
  if (!aim) return;
  const reserved = task.enabledFallback && atom.fallback ? source.rawDamage * atom.fallback.reserve : undefined;
  const reservation = reserved !== undefined && host.reserve(aim.id, reserved) ? reserved : undefined;
  if (atom.launchSounds) {
    const sound = atom.launchSounds[task.soundIndex % atom.launchSounds.length]!;
    host.emitSfx(sound, skillCastVolume(sound, atom.soundVolume), atom.soundLimit);
  }
  host.emitFx(aim.x, aim.y, 40, atom.fx, atom.flightMs);
  host.schedule(atom.flightMs, { kind: 'impact', source, aim,
    impactRange: task.enabledFallback ? atom.fallback?.impactRange : undefined, reservation });
}

/** 推進一筆到期原子。呼叫者持有全場唯一的排程順序。 */
export function runSkillAtomTask(task: SkillAtomTask, host: SkillAtomImpactHost): void {
  switch (task.kind) {
    case 'showFx':
      host.emitFx(task.x, task.y, task.radius, task.fx, task.durationMs);
      return;
    case 'playSound':
      host.emitSfx(task.event.sound, task.event.volume, task.event.limit);
      return;
    case 'hitFeedback':
      host.showHitFeedback(task);
      return;
    case 'areaHit':
      hitAreaPulse(task, host);
      return;
    case 'coneVolley':
      hitConeVolley(task, host);
      return;
    case 'coneEcho':
      hitConeEcho(task, host);
      return;
    case 'projectile':
      host.spawnProjectile(task.projectile);
      return;
    case 'launch':
      launch(task, host);
      return;
    case 'zoneHit': {
      const { skillId, rawDamage, element, hitFlags, fromX, fromY } = task.source;
      host.dealDirectDamage({ targetId: task.targetId, skillId, rawDamage, element, hitFlags, fromX, fromY, isBasic: false });
      return;
    }
    case 'impact': {
      if (task.reservation !== undefined) host.release(task.aim.id, task.reservation);
      const hit = host.findEnemyById(task.aim.id) ?? (task.impactRange !== undefined
        ? findNearestBoltReplacement(host, task.aim, task.impactRange, false) : undefined);
      if (hit) {
        const { skillId, isBasic, rawDamage, element, hitFlags, fromX, fromY, series } = task.source;
        host.dealDirectDamage({ targetId: hit.id, rawDamage, skillId, element, hitFlags, fromX, fromY, isBasic,
          ...(series && { numberSeries: series }) });
      }
      return;
    }
    case 'pulse': {
      const { source, scatter } = task;
      let { fromX: x, fromY: y } = source;
      if (scatter !== undefined) {
        const angle = host.rng() * Math.PI * 2;
        const distance = Math.sqrt(host.rng()) * scatter;
        x += Math.cos(angle) * distance;
        y += Math.sin(angle) * distance * 0.7;
      }
      if (task.deityFinal) host.emitFx(x, y, task.radius, 'fx_lord_of_vermilion', 450);
      host.damageArea(source, x, y, task.radius, {
        thunderstormWave: task.sound ? task.wave : undefined,
        part: task.deityFinal ? 'Lord of Vermilion' : undefined,
      });
    }
  }
}

/** 按資料登記各波，地面座標和原傷害在這次施放內固定。 */
function pulse(atom: Extract<SkillAtom, { type: 'Pulse' }>, cast: SkillAtomCast): boolean {
  const area = cast.area;
  if (!area) return false;
  const { x, y, hits, waveBaseRadius, scatterRadius } = area;
  const series = hits > 1 ? createDamageNumberSeries(cast.host, atom.firstMs + (hits - 1) * atom.gapMs) : undefined;
  const source = { ...damageSource(cast, series), fromX: x, fromY: y, rawDamage: cast.rawDamage * atom.area.damage.scale };
  for (let wave = 0; wave < hits; wave++) {
    cast.impacts.schedule(atom.firstMs + atom.gapMs * wave, { kind: 'pulse', source, wave,
      radius: waveBaseRadius, scatter: scatterRadius, sound: atom.area.sound !== undefined });
  }
  if (atom.deityScatter && cast.deityRank > 0 && scatterRadius !== undefined) {
    const finale = { ...source,
      rawDamage: source.rawDamage * deityScale('thunderstorm', cast.deityRank) * hits,
      isBasic: false, series: undefined, hitFlags: { ...cast.hitFlags, knock: 180 } };
    cast.impacts.schedule(atom.firstMs + atom.gapMs * hits, { kind: 'pulse', source: finale,
      wave: hits, radius: scatterRadius, sound: true, deityFinal: true });
  }
  return true;
}

/** 設定召喚區的既有生命期與延遲命中。每個召喚物抽一個角度。 */
function summon(atom: Extract<SkillAtom, { type: 'Summon' }>, cast: SkillAtomCast): void {
  const { host } = cast;
  const angle = host.rng() * Math.PI * 2;
  host.spawnZone({
    skillId: cast.slot.id, kind: 'ground',
    x: host.playerX + Math.cos(angle) * atom.xSpread, y: host.playerY + Math.sin(angle) * atom.ySpread,
    radius: atom.radius * host.stats.areaMult * cast.areaFactor,
    ttlMs: Math.round(atom.baseMs * cast.durationFactor), tickMs: atom.tickMs, firstTickMs: atom.firstTickMs,
    nearestTargetDelayMs: atom.targetDelayMs, rawDamagePerTick: atom.damage * cast.damageFactor,
    element: cast.spec.element, fx: atom.fx, hitFlags: cast.hitFlags,
  });
}

/** 經共用戰鬥介面執行一個原子。技能 ID 不決定節點順序。 */
function visit(atom: SkillAtom, cast: SkillAtomCast): boolean {
  const { host, slot, area } = cast;
  switch (atom.type) {
    case 'Emit': return emitStrikes(atom, cast);
    case 'DirectStrike': return !!cast.direct && strikeTargets(atom, cast.direct, damageSource(cast), host, cast.impacts, cast.spec);
    case 'Orbit': return !!cast.orbit && spawnSkillOrbits(atom, cast.orbit, damageSource(cast), host, cast.spec);
    case 'ProjectileVolley': return cast.projectile ? emitProjectileVolley(cast.projectile, atom.fx) : false;
    case 'AreaPulse': return !!area && scheduleAreaPulses(atom, area, areaDamageSource(cast), host, cast.impacts, cast.spec);
    case 'ConeVolley':
      return scheduleConeVolleys(atom, areaDamageSource(cast), host, cast.impacts, cast.spec,
        cast.coneVolleys, host.stats.areaMult * cast.areaFactor, cast.deityRank);
    case 'ResolveArea': return !!area;
    case 'Pulse': return pulse(atom, cast);
    case 'RequireEnemy': return !!host.findNearestEnemy(atom.range);
    case 'ApplyStatus': {
      const value = atom.value === 'blessingDamage' ? cast.blessingDamage : atom.value === 'blessHaste'
        ? cast.blessHaste : cast.deityRank > 0
          ? (1.5 + 0.25 * (cast.deityRank - 1)) * (1 + host.stats.matk / 150) : 0;
      if (value > 0 || atom.value === 'blessingDamage') host.applyBuff(atom.status, value, Math.round(atom.baseMs * cast.durationFactor));
      return true;
    }
    case 'Summon':
      summon(atom, cast);
      return true;
    case 'Visual':
      host.emitFx(area?.x ?? host.playerX, area?.y ?? host.playerY,
        atom.radius === 'area' ? area?.waveBaseRadius ?? 0 : atom.radius, atom.fx, atom.durationMs);
      return true;
    case 'Sound':
      host.emitSfx(atom.sound, skillCastVolume(atom.sound, atom.volume), atom.limit);
      return true;
    case 'CastCue':
      host.emitSkillCast(slot.id, host.facingX, host.facingY, !slot.isBasic);
      return true;
  }
}

/** 釋放已驗證的技能程式；返回舊技能槽所需的成功旗標。 */
export function executeSkillAtoms(program: SkillProgram, cast: SkillAtomCast): boolean {
  return runActionNode(program.root, cast, 1 + Math.max(0, cast.countBonus), visit);
}
