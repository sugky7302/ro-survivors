import { releaseCastRandom } from './cast-resources';
import { bossAtomImpact } from '../boss-atom-impacts';
import { enqueueBossAtom } from '../boss-atom-queue';
import { clampToMap, facePoint, blinkPoint } from './movement';
import { emitBossImpact, shadowSmoke } from './effects';
import { warnTreeAtom } from './warnings';
import type { TaskHandlers } from './handlers';

export const actionHandlers = {
  /** 在工作時間重新起算攻擊動畫。 */
  pose(task, { brain }) {
    const { at } = task;
    brain.animStart = at;
  },
  /** 令首領從目前位置躍向指定落點。 */
  hop(task, { monster, brain, tree }) {
    const { at } = task;
    facePoint(monster, task.to);
    brain.motion = { from: { x: monster.x, y: monster.y }, to: task.to, start: at,
      end: at + task.durationMs, kind: 'jump', jumpHeight: task.height };
    tree.motionHandle = task.handle;
  },
  /** 將潛地狀態綁定到本次招式，供中斷取消。 */
  burrow(task, { monster, brain, tree, host }) {
    const { at } = task;
    brain.burrow = { until: at + task.durationMs, start: at, sinkMs: task.sinkMs };
    tree.burrowHandle = task.handle;
    emitBossImpact(host, { x: monster.x, y: monster.y }, 70, bossAtomImpact('burrowStart'));
  },
  /** 只結束同一招式仍持有的移動與飛行。 */
  finish(task, { brain, tree }) {
    if (tree.motionHandle === task.handle) tree.motionHandle = undefined;
    if (tree.flightHandle === task.handle) {
      tree.flightHandle = undefined;
      brain.flight = undefined;
    }
  },
  /** 讓首領開始隱身，並保留飛行時間。 */
  shadowIntro(task, { monster, brain, host }) {
    const { at } = task;
    emitBossImpact(host, { x: monster.x, y: monster.y }, 45, { fx: 'fx_smoke' });
    brain.flight = { until: at + 2200, elevation: 0, opacity: 1 };
    brain.fade = { start: at, from: 1, to: 0, durationMs: 300 };
  },
  /** 在場地範圍內現身並面向鎖定目標。 */
  shadowSurface(task, { monster, brain, host }) {
    const { at } = task;
    const point = clampToMap(host.bounds, task.to);
    monster.x = point.x;
    monster.y = point.y;
    facePoint(monster, task.aim);
    brain.animStart = at;
    brain.fade = { start: at, from: 0, to: 1, durationMs: 150 };
  },
  /** 從工作時間開始計算淡出。 */
  shadowFade(task, { brain }) {
    const { at } = task;
    brain.fade = { start: at, from: 1, to: 0, durationMs: 280 };
  },
  /** 從原位置淡出，在淡出完成時排入瞬移落點工作。 */
  blinkStart(task, { monster, brain, tree, host }) {
    const { at } = task;
    shadowSmoke(host, monster, 45);
    const durationMs = task.fadeMs ?? 320;
    brain.fade = { start: at, from: 1, to: 0, durationMs };
    enqueueBossAtom(tree.queue, { ...task, type: 'blinkLand', at: at + durationMs });
  },
  /** 沿用本次招式的亂數尋找落點，最後一次瞬移才釋放亂數。 */
  blinkLand(task, { monster, brain, tree, host, battle }) {
    const { at } = task;
    const rng = tree.randomByHandle.get(task.handle)!;
    const point = blinkPoint(host.bounds, host.target() ?? task.fallback, rng, 55, 85, 12);
    if (task.last) releaseCastRandom(tree, task.handle);
    monster.x = point.x;
    monster.y = point.y;
    facePoint(monster, host.target() ?? task.fallback);
    brain.fade = { start: at, from: 0, to: 1, durationMs: 150 * (task.fadeMs ?? 320) / 320 };
    shadowSmoke(host, point, 45);
    warnTreeAtom(battle, brain, tree, host, {
      type: 'warn', at, handle: task.handle, area: { kind: 'circle', ...point, radius: task.radius },
      windupMs: task.windupMs, multiplier: task.multiplier, fx: task.fx ?? 'moonHit', pose: true, skillKey: task.skillKey,
    });
  },
} satisfies Partial<TaskHandlers>;
