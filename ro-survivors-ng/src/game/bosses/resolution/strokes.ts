import { releaseCastRandom } from './cast-resources';
import { RESIDUE_INTERVAL_MS, STROKE_STEP_MS } from '../../monsters/boss-strokes';
import { enqueueBossAtom } from '../boss-atom-queue';
import { fieldOffset } from '../geometry';
import { sketchStroke, strokeBezier, strokePath } from '../stroke-path';
import { emitBossImpact, setTreeTrace } from './effects';
import type { TaskHandlers } from './handlers';
import { walkableLanding } from './movement';

export const strokeHandlers = {
  /** 每筆瞄準時才抽取曲線。目標消失時使用施放時保留的座標。 */
  aimStroke(task, { tree, host, brain, battle }) {
    const { handle, at, curve } = task;
    const rng = tree.randomByHandle.get(handle);
    releaseCastRandom(tree, handle);
    if (!rng) return;
    const target = host.target() ?? task.fallback;
    const angle = rng() * Math.PI * 2;
    const side = rng() < 0.5 ? -1 : 1;
    const points = strokeBezier(fieldOffset(target, angle, curve.reach),
      fieldOffset(target, angle + Math.PI / 2, side * curve.bend),
      fieldOffset(target, angle, -curve.reach), curve.steps);
    brain.animStart = at;
    const plan = sketchStroke(handle, at + curve.sketchMs, points, curve.brush, battle.nextWarning++, battle.nextWarning++);
    setTreeTrace(brain, plan.task.previewId, 'ink_sketch', plan.areas);
    enqueueBossAtom(tree.queue, { ...plan.task, skillKey: task.skillKey });
  },

  /** 預告結束才安排筆尖、殘墨與清除，保留同時刻工作的原始次序。 */
  startStroke({ at, handle, skillKey, previewId, stroke }, { tree, host, brain }) {
    brain.traces?.delete(previewId);
    if (stroke.sound) emitBossImpact(host, stroke.points[0]!, stroke.width, stroke.sound);
    enqueueBossAtom(tree.queue, { type: 'paintStroke', handle, skillKey, stroke, elapsed: 0, hit: false,
      at: at + Math.min(STROKE_STEP_MS, stroke.paintMs) });
    if (stroke.residueDamage > 0) {
      for (let ms = STROKE_STEP_MS; ms < stroke.lingerMs; ms += RESIDUE_INTERVAL_MS) {
        enqueueBossAtom(tree.queue, { type: 'strokeResidue', at: at + (stroke.paintMs + ms), handle, skillKey, stroke });
      }
    }
    enqueueBossAtom(tree.queue, { type: 'clearTraces', at: at + (stroke.paintMs + stroke.lingerMs),
      handle, skillKey, ids: [stroke.inkId] });
  },

  /** 掃過上次筆尖到這次筆尖的區間。只在首次碰觸玩家時造成主要傷害。 */
  paintStroke(task, { tree, host, brain, monster }) {
    const { stroke } = task;
    const path = strokePath(stroke.points);
    const elapsed = task.elapsed + Math.min(STROKE_STEP_MS, stroke.paintMs - task.elapsed);
    const head = path.length * elapsed / stroke.paintMs;
    const previous = path.length * task.elapsed / stroke.paintMs;
    const target = host.target();
    const hit = !task.hit && stroke.damage > 0 && !!target &&
      path.distanceTo(target, Math.max(0, previous - stroke.width / 2), head) < stroke.width / 2 + 10;
    if (hit) host.hurt(monster.damage * stroke.damage, undefined, undefined, task.skillKey);
    setTreeTrace(brain, stroke.inkId, 'ink_stroke',
      head === path.length ? path.segments(stroke.width) : path.segments(stroke.width, 0, head));
    if (elapsed < stroke.paintMs) {
      enqueueBossAtom(tree.queue, { ...task, elapsed, hit: task.hit || hit,
        at: task.at + Math.min(STROKE_STEP_MS, stroke.paintMs - elapsed) });
    }
  },

  /** 殘墨使用整條路徑判定，不增加筆尖的角色半徑容差。 */
  strokeResidue({ stroke, skillKey }, { host, monster }) {
    const target = host.target();
    if (target && strokePath(stroke.points).distanceTo(target) < stroke.width / 2) {
      host.hurt(monster.damage * stroke.residueDamage, undefined, undefined, skillKey);
    }
  },

  /** 只清除這筆工作持有的軌跡。 */
  clearTraces(task, { brain }) {
    for (const id of task.ids) brain.traces?.delete(id);
  },

  /** 落點仍需可通行。只有召喚成功時才播放煙霧。 */
  spawnAt(task, { host, monster }) {
    const safe = walkableLanding(host.bounds, monster, task.point);
    if (host.spawn(task.defId, safe.x, safe.y)) {
      host.emit({ type: 'fx', ...safe, radius: 22, fx: 'fx_smoke', strKey: 'fx_smoke', terrainOverlay: true });
    }
  },
} satisfies Partial<TaskHandlers>;
