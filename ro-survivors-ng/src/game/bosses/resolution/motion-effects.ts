import { enqueueBossAtom } from '../boss-atom-queue';
import { startPoison } from './volleys';
import { fieldAngle, fieldCircle, fieldOffset } from '../geometry';
import { emitBossImpact } from './effects';
import { facePoint, sweepDash } from './movement';
import type { ResolutionFrame, TaskByType, TaskHandlers } from './handlers';

export const motionEffectHandlers = {
  /** 從前一段實際停下的位置出發，避免障礙物讓下一段瞬移。 */
  dashStep(task, { monster, brain, tree }) {
    facePoint(monster, task.to);
    brain.animStart = task.at;
    brain.motion = { from: { x: monster.x, y: monster.y }, to: task.to, start: task.at,
      end: task.at + task.durationMs, kind: 'dash' };
    tree.motionHandle = task.handle;
  },

  /** 依到期時的首領位置播放軌跡。音效只隨指定的取樣點播放。 */
  trailBurst(task, { monster, host }) {
    const point = { x: monster.x, y: monster.y };
    const { radius, fx, sound } = task.effect;
    host.emit({ type: 'boss_area_fx', area: fieldCircle(point, radius), style: 'wave', terrainOverlay: true });
    emitBossImpact(host, point, radius, { fx, ...sound });
  },

  /** 依二次減速曲線計算單步位移。每一步從玩家當下座標重新檢查障礙物。 */
  knockback(task, { host, tree }) {
    const { elapsed, push, angle } = task;
    const { distance, durationMs, stepMs } = push;
    const player = host.target();
    if (player) {
      const total = distance * (1 - (1 - elapsed / durationMs) ** 2);
      const previous = distance * (1 - (1 - (elapsed - stepMs) / durationMs) ** 2);
      host.pullPlayer?.(sweepDash(host.bounds, player, fieldOffset(player, angle, total - previous)));
    }
    if (elapsed < durationMs) {
      enqueueBossAtom(tree.queue, { ...task, at: task.at + stepMs, elapsed: elapsed + stepMs });
    }
  },
} satisfies Partial<TaskHandlers>;

/** 衝刺取樣排在每段的中點，第一段才附帶音效。 */
export function scheduleDashTrail(task: TaskByType['impact'], { host, tree }: ResolutionFrame): void {
  if (!task.dash?.trail) return;
  const { durationMs, trail } = task.dash;
  const { count, radius, fx, sound } = trail;
  host.emit({ type: 'boss_area_fx', area: task.area, style: 'charge', terrainOverlay: true });
  for (let index = 0; index < count; index++) {
    enqueueBossAtom(tree.queue, { type: 'trailBurst', at: task.at + ((index + 0.5) / count) * durationMs,
      handle: task.handle, skillKey: task.skillKey, effect: { radius, fx, sound: index === 0 ? sound : undefined } });
  }
}

/** 玩家位於傷害範圍內時才套用狀態或登記擊退。 */
export function applyHitStatus(task: TaskByType['impact'], frame: ResolutionFrame): void {
  const { host, tree } = frame;
  const status = task.onHit;
  if (!status) return;
  if (status.kind === 'silence') host.silencePlayer?.(status.durationMs);
  else if (status.kind === 'timeStop') host.stopPlayerTime?.(status.durationMs);
  else if (status.kind === 'freeze') host.inflictPlayerStatus?.('freeze', status.chance);
  else if (status.kind === 'slow') host.geffen?.slowPlayer(status.factor, status.durationMs);
  else if (status.kind === 'poison') startPoison(task, frame);
  else if (task.area.kind === 'cone') {
    const target = status.radial ? host.target() ?? task.pushFallback : undefined;
    const angle = target ? fieldAngle(task.area, target) : task.area.angle;
    enqueueBossAtom(tree.queue, { type: 'knockback', at: task.at + status.stepMs, handle: task.handle,
      angle, elapsed: status.stepMs, push: status });
  }
}
