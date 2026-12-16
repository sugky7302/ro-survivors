import { releaseCastRandom } from './cast-resources';
import { TimelineEvent } from '@engine';
import { resumeTimeline } from './timeline';
import type { BattleBossArea } from '../../events/combat';
import { tidePillarBlocksImpact } from '../deep_tide_rift/pillar-runtime';
import { executeFestivalCue } from '../../modes/festival';
import { executeKoboldCue } from '../kobold-encounter-runtime';
import { goblinBeforeHit, goblinAfterHit } from '../goblin-encounter-runtime';
import { bossAtomImpact } from '../boss-atom-impacts';
import { enqueueBossAtom, type BossAtomTask } from '../boss-atom-queue';
import type { TreeBinding } from '../boss-state';
import { clampToMap } from './movement';
import { emitBossImpact, emitPointEffects, emitTreeGoldBurst, findEncounterUnit } from './effects';
import { impactTreeDustCharge, hitGroundCharge, enqueueChargeTrail } from './charges';
import { removeTreeWarning } from './warnings';
import { isInsideBossArea } from '../geometry';
import { applyHitStatus, scheduleDashTrail } from './motion-effects';
import { hitScriptedArea, hitTreeArea } from './damage';
import { finishLanding } from './flight';
import { hatchUnit } from './incubation';
import { emitConeSplash } from './volleys';
import { getGoblinRuntime } from './goblin';
import { getKoboldRuntime } from './kobold';
import { getFestivalRuntime } from './festival';
import { resolveVision } from './trace-zones';
import { enqueueTreeFire, enqueueTreeZone } from './zones';
import type { ResolutionFrame, TaskByType } from './handlers';

/** 結算預警。原招式附加的效果和火區先於實際傷害。 */
export function impactTreeAtom(task: TaskByType['impact'], frame: ResolutionFrame): void {
  const { monster, brain, tree, host, battle } = frame;
  if (!removeTreeWarning(brain, task.warningId)) return;
  const { area, at, multiplier } = task;
  if (task.pose) brain.animStart = at;
  // 預警完成就能接續，傷害是否成立要等玩家的防禦與復活流程結束。
  if (task.continuation) resumeTimeline(task, frame, TimelineEvent.OnResolve);
  if (task.surfaceMs !== undefined) {
    const point = clampToMap(host.bounds, area);
    monster.x = point.x;
    monster.y = point.y;
    brain.burrow = task.surfaceMs > 0 && brain.burrow ? { ...brain.burrow, start: at, sinkMs: task.surfaceMs } : undefined;
    if (!brain.burrow) tree.burrowHandle = undefined;
    const dustRadius = area.radius * 0.8;
    if (task.fx === 'goldExcavate') {
      emitTreeGoldBurst(host, area, area.radius);
      emitBossImpact(host, area, dustRadius, bossAtomImpact('silentDust'));
    } else {
      emitBossImpact(host, area, dustRadius, bossAtomImpact('dust', dustRadius));
    }
  }
  if ((task.fx === 'dustCharge' || task.fx === 'streakCharge') && area.kind === 'line') {
    impactTreeDustCharge(monster, brain, tree, host, area, task);
    return;
  }
  if (task.dash) {
    const { to, durationMs } = task.dash;
    const end = at + durationMs;
    brain.motion = { from: { x: area.x, y: area.y }, to, start: at, end, kind: 'dash' };
    tree.motionHandle = task.handle;
    if (task.dash.trail) scheduleDashTrail(task, frame);
    else enqueueBossAtom(tree.queue, { type: 'finish', at: end, handle: task.handle });
  }
  if (task.chargeTrail && area.kind === 'line') {
    if (task.chargeTrail.trail.material === 'gold') {
      host.emit({ type: 'boss_area_fx', area, style: 'gold_dash', terrainOverlay: true });
    }
    enqueueChargeTrail(tree, task, area, task.chargeTrail);
    hitGroundCharge(monster, host, area, multiplier, task.skillKey);
    return;
  }
  if (task.centerEffect && task.center) {
    const { fx, radius } = task.centerEffect;
    const center = { kind: 'circle', ...task.center, radius } as const;
    const effect = bossAtomImpact(fx, radius);
    if (effect.areaFx) host.emit({ type: 'boss_area_fx', area: center, style: effect.areaFx, terrainOverlay: true });
    if (task.pose) emitBossImpact(host, task.center, radius, effect);
  }
  if (task.splash) emitConeSplash(task, frame);
  else if (task.impactSound) emitBossImpact(host, area, area.radius, task.impactSound);
  if (task.leadImpact && task.center) {
    const radius = area.kind === 'line' ? area.width : area.radius;
    emitBossImpact(host, task.center, radius, { ...task.leadImpact.sound, shake: task.leadImpact.shake });
  }
  if (task.lineEffect && area.kind === 'line') {
    const { count, radius, fx } = task.lineEffect;
    const impact = bossAtomImpact(fx, radius);
    for (let index = 0; index < count; index++) {
      const distance = area.radius * index / (count - 1);
      emitBossImpact(host, { x: area.x + Math.cos(area.angle) * distance, y: area.y + Math.sin(area.angle) * distance }, radius, impact);
    }
  }
  const koboldCue = task.koboldCue;
  const koboldHits = koboldCue
    ? executeKoboldCue(koboldCue, area, getKoboldRuntime(frame, task)) : true;
  if (task.hatch) return hatchUnit(task, frame);
  if (task.dive) finishLanding(task, frame);
  if (task.overlay) host.emit({ type: 'boss_area_fx', area, style: task.overlay, terrainOverlay: true });
  if (task.endpointEffect && task.endpoint) {
    const { radius, fx, sound } = task.endpointEffect;
    emitBossImpact(host, task.endpoint, radius, { fx, ...sound });
  }
  if (task.zone) {
    const { x, y } = task.endpoint ?? area;
    const { radius, durationMs, ...spec } = task.zone;
    enqueueTreeZone(battle, brain, tree, task, { kind: 'circle', x, y, radius }, durationMs, spec);
  }
  const goblinCue = task.goblinCue;
  if (goblinCue) goblinBeforeHit(goblinCue, area, getGoblinRuntime(frame, task));
  if (task.cue) executeFestivalCue(task.cue, area, getFestivalRuntime(frame, task));
  if (task.clearGuard) brain.guard = undefined;
  if (task.pointEffect) emitPointEffects(host, task.pointEffect);
  if (task.impactShake) emitBossImpact(host, area, area.radius, { shake: task.impactShake });
  if (task.spray && area.kind === 'cone') enqueueTreeBubbles(tree, task, area, task.spray);
  if (task.fx === 'sword') {
    const ring = { kind: 'ring', x: area.x, y: area.y, radius: 270, innerRadius: 258 } as const;
    host.emit({ type: 'boss_area_fx', area: ring, style: 'slash', terrainOverlay: true });
  }
  const impact = bossAtomImpact(task.fx, area.radius);
  if (impact.areaFx) host.emit({ type: 'boss_area_fx', area, style: impact.areaFx, terrainOverlay: true });
  emitBossImpact(host, area, area.radius, impact);
  if (task.fireMs !== undefined) enqueueTreeFire(battle, brain, tree, task, task.fireMs);
  if (task.damageZone && area.kind === 'circle') {
    const { style, durationMs, intervalMs, multiplier } = task.damageZone;
    enqueueTreeZone(battle, brain, tree, task, area, durationMs, { style, damage: { intervalMs, multiplier } });
  } else if ((task.fx === 'poisonFog' || task.fx === 'poisonFogLead') && area.kind === 'circle') {
    enqueueTreeZone(battle, brain, tree, task, area, 6000, { style: 'poison', damage: { intervalMs: 500, multiplier: 0.3 } });
  }
  if (task.skipDamage || (task.pillarId !== undefined &&
      tidePillarBlocksImpact(findEncounterUnit(host.geffen, task.pillarId)))) return;
  if (task.shelters) {
    const target = host.target();
    if (target && task.shelters.some(({ x, y }) => Math.hypot(target.x - x, target.y - y) < 75)) return;
  }
  if (!koboldHits) return;
  if (task.trueDamage !== undefined || koboldCue?.kind === 'formation') {
    hitScriptedArea(battle, monster, host, task);
    return;
  }
  const claimCounter = host.dodgeCounter && (() => {
    const used = tree.counteredHandles ??= new Set<number>();
    if (used.has(task.handle)) return false;
    used.add(task.handle);
    return true;
  });
  const hit = hitTreeArea(monster, host, area, multiplier, task.skillKey, claimCounter, task.continuation ? (result) => {
    resumeTimeline(task, frame, TimelineEvent.OnHit);
    if (result === TimelineEvent.OnKill) resumeTimeline(task, frame, TimelineEvent.OnKill);
  } : undefined);
  const origin = task.counterOrigin;
  // 若追蹤預警自行移開，即使玩家沒動也會落空。原站位仍會被擊中才算閃避。
  if (!hit && claimCounter && origin && !monster.dead && multiplier > 0 && host.target() &&
      isInsideBossArea(area, origin.x, origin.y)) host.dodgeCounter?.(claimCounter);
  // 沉默只有範圍判定。零傷害不得觸發受擊、吸血或卡片。
  const target = task.onHit?.kind === 'silence' && !monster.dead ? host.target() : undefined;
  if (task.onHit && (hit || (target && isInsideBossArea(area, target.x, target.y)))) applyHitStatus(task, frame);
  if (goblinCue && hit) goblinAfterHit(goblinCue, getGoblinRuntime(frame, task));
  if (task.vision) resolveVision(task, frame, hit);
  if (hit && task.oncePerHandle) {
    for (let index = 0; index < tree.queue.length; index++) {
      const pending = tree.queue[index]!;
      if (pending.type === 'impact' && pending.handle === task.handle) {
        // 已擷取的快照可能仍持有工作。只更新目前場次的排程。
        tree.queue[index] = { ...pending, skipDamage: true };
      }
    }
  }
}

/** 鎖定一輪泡泡的飛行參數。兩輪使用同一施放亂數。 */
function enqueueTreeBubbles(
  tree: TreeBinding, task: Extract<BossAtomTask, { type: 'impact' }>,
  area: Extract<BattleBossArea, { kind: 'cone' }>, spray: NonNullable<typeof task.spray>,
): void {
  const { handle, at } = task;
  const rng = tree.randomByHandle.get(handle)!;
  for (let index = 0; index < spray.bubbles; index++) {
    const direction = area.angle + (rng() * 2 - 1) * area.halfAngle * 0.85;
    const distance = area.radius * (0.45 + rng() * 0.55);
    const radius = 9 + rng() * 16;
    const durationMs = 240 + rng() * 300;
    const from = { x: area.x + Math.cos(direction) * 24, y: area.y + Math.sin(direction) * 24 };
    const to = { x: area.x + Math.cos(direction) * distance, y: area.y + Math.sin(direction) * distance };
    enqueueBossAtom(tree.queue, { type: 'bubble', at: at + index / spray.bubbles * spray.durationMs,
      handle, from, to, radius, durationMs });
  }
  if (spray.last) releaseCastRandom(tree, handle);
}
