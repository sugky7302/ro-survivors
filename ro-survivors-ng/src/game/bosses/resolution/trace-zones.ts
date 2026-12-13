import { releaseCastRandom } from './cast-resources';
import { STROKE_STEP_MS } from '../../monsters/boss-strokes';
import { enqueueBossAtom } from '../boss-atom-queue';
import { fieldCircle, fieldOffset } from '../geometry';
import { strokePath } from '../stroke-path';
import { hitTreeArea } from './damage';
import { emitBossImpact, setTreeTrace } from './effects';
import type { ResolutionFrame, TaskByType, TaskHandlers } from './handlers';
import { walkableLanding } from './movement';

/** 命中才啟動視野限制。同一時間只能有一個來源，失手或重複命中都不抽取新座標。 */
export function resolveVision(
  task: TaskByType['impact'], { tree, host, battle, monster, brain }: ResolutionFrame, hit: boolean,
): void {
  const { at, handle, vision } = task;
  const rng = tree.randomByHandle.get(handle);
  releaseCastRandom(tree, handle);
  const target = hit ? host.target() : undefined;
  if (!vision || !rng || !target || (battle.inkVision && at < battle.inkVision.until)) return;
  battle.inkVision = { source: monster, until: at + vision.durationMs };
  const point = walkableLanding(host.bounds, monster, fieldOffset(target, rng() * Math.PI * 2, vision.distance));
  const traceId = battle.nextWarning++;
  setTreeTrace(brain, traceId, 'ink_water', [fieldCircle(point, vision.radius)]);
  host.emit({ type: 'announce', key: vision.announcement });
  enqueueBossAtom(tree.queue, { type: 'washVision', at: at + STROKE_STEP_MS, handle, skillKey: task.skillKey,
    point, traceId, elapsed: STROKE_STEP_MS, vision });
}

/** 安全區只涵蓋路徑的可見區間。起筆時立即判定，到期時同時移除遮罩。 */
function advanceCorridor(task: TaskByType['moveCorridor'], { brain, tree, host, monster }: ResolutionFrame): void {
  const { corridor, elapsed, cleanId, shadeId, points } = task;
  if (elapsed >= corridor.durationMs) {
    brain.traces?.delete(cleanId);
    brain.traces?.delete(shadeId);
    return;
  }
  const path = strokePath(points);
  const head = Math.min(path.length, Math.max(1, elapsed / corridor.durationMs * path.length));
  const tail = Math.max(0, head - corridor.length);
  setTreeTrace(brain, cleanId, 'ink_clean', path.segments(corridor.width, tail, head));
  const target = host.target();
  if (elapsed % corridor.intervalMs === 0 && target && path.distanceTo(target, tail, head) > corridor.width / 2) {
    host.hurt(monster.damage * corridor.damage, undefined, undefined, task.skillKey);
  }
  enqueueBossAtom(tree.queue, { ...task, at: task.at + STROKE_STEP_MS, elapsed: elapsed + STROKE_STEP_MS });
}

export const traceZoneHandlers = {
  /** 佔領完成時清除印記。若先到期，無論玩家是否受傷都回復首領生命。 */
  capturePoint(task, { brain, host, monster, tree }) {
    const { point, elapsed, traceId, seal } = task;
    if (elapsed >= seal.durationMs) {
      const area = fieldCircle(point, seal.burstRadius);
      brain.traces?.delete(traceId);
      host.emit({ type: 'boss_area_fx', area, style: 'ink_burst', terrainOverlay: true });
      hitTreeArea(monster, host, area, seal.multiplier, task.skillKey);
      monster.hp = Math.min(monster.maxHp, monster.hp + monster.maxHp * seal.heal);
      return;
    }
    const target = host.target();
    const inside = target && Math.hypot(target.x - point.x, target.y - point.y) < seal.radius;
    const progress = inside ? task.progress + STROKE_STEP_MS : Math.max(0, task.progress - STROKE_STEP_MS * seal.decay);
    if (progress >= seal.captureMs) {
      brain.traces?.delete(traceId);
      host.emit({ type: 'boss_area_fx', area: fieldCircle(point, seal.radius), style: 'wash', terrainOverlay: true });
      emitBossImpact(host, point, seal.radius, seal.sound);
      return;
    }
    const radius = seal.radius * (1 - seal.shrink * progress / seal.captureMs);
    setTreeTrace(brain, traceId, 'ink_seal', [fieldCircle(point, radius)]);
    enqueueBossAtom(tree.queue, { ...task, at: task.at + STROKE_STEP_MS, elapsed: elapsed + STROKE_STEP_MS, progress });
  },

  /** 到達水區、失去目標或到期時解除視野限制。只有到達時播放洗墨特效。 */
  washVision(task, { battle, brain, host, monster, tree }) {
    const { point, elapsed, traceId, vision } = task;
    const target = host.target();
    const reached = target && Math.hypot(target.x - point.x, target.y - point.y) < vision.radius;
    if (reached || !target || elapsed >= vision.durationMs) {
      brain.traces?.delete(traceId);
      if (battle.inkVision?.source === monster) battle.inkVision = undefined;
      if (reached) {
        host.emit({ type: 'boss_area_fx', area: fieldCircle(point, vision.radius), style: 'wash', terrainOverlay: true });
        emitBossImpact(host, point, vision.radius, vision.sound);
      }
      return;
    }
    if (elapsed % vision.intervalMs === 0) host.hurt(monster.damage * vision.damage, undefined, undefined, task.skillKey);
    enqueueBossAtom(tree.queue, { ...task, at: task.at + STROKE_STEP_MS, elapsed: elapsed + STROKE_STEP_MS });
  },

  /** 依經過時間縮小安全圈。寬限時間內只顯示邊界。 */
  shrinkRing(task, { brain, host, tree, monster }) {
    const { point, elapsed, traceId, ring } = task;
    if (elapsed >= ring.durationMs) {
      brain.traces?.delete(traceId);
      return;
    }
    const radius = ring.start - (ring.start - ring.end) * elapsed / ring.durationMs;
    setTreeTrace(brain, traceId, 'ink_frame', [{ kind: 'ring', ...point, radius: ring.outer, innerRadius: radius }]);
    if (elapsed >= ring.graceMs && elapsed % ring.intervalMs === 0) {
      const target = host.target();
      if (target && Math.hypot(target.x - point.x, target.y - point.y) > radius) {
        host.hurt(monster.damage * ring.damage, undefined, undefined, task.skillKey);
      }
    }
    enqueueBossAtom(tree.queue, { ...task, at: task.at + STROKE_STEP_MS, elapsed: elapsed + STROKE_STEP_MS });
  },

  /** 移除草稿後在相同時刻開啟安全路徑。 */
  startCorridor({ previewId, ...task }, frame) {
    frame.brain.traces?.delete(previewId);
    advanceCorridor({ ...task, type: 'moveCorridor', elapsed: 0 }, frame);
  },
  moveCorridor: advanceCorridor,
} satisfies Partial<TaskHandlers>;
