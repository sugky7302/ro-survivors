import type { BossAtomTask } from './boss-atom-queue';

/** 版本 1 的金字塔快照把固定組合寫成短代碼。只在能完整還原演出時使用。 */
type WarningTask = Extract<BossAtomTask, { type: 'warn' | 'impact' }>;

const shellShake = { durationMs: 350, magnitude: 7 };
const tileSound = { sound: 'ef_coin', volume: 0.5, limit: 3 } as const;
const tileShake = { durationMs: 150, magnitude: 3 };

/** 產生相容的快照副本。自訂音效、震動與落點若無對應代碼，直接保存共用欄位。 */
export function capturePyramidCue(task: WarningTask): WarningTask {
  const { area, pointEffect, impactSound, impactShake, clearGuard } = task;
  if (pointEffect) {
    const { fx, points, radius } = pointEffect;
    const { pointEffect: _effect, ...rest } = task;
    if (fx === 'blackBubble' && points.length <= 3) {
      return { ...rest, pyramidCue: { kind: 'native', points, radius } };
    }
    if (fx !== 'goldBurst' || points.length !== 1) return task;
    const point = points[0]!;
    if (clearGuard && area.kind === 'circle' && point.x === area.x && point.y === area.y && radius === area.radius &&
        impactShake?.durationMs === shellShake.durationMs && impactShake.magnitude === shellShake.magnitude) {
      const { clearGuard: _clear, impactShake: _shake, ...shell } = rest;
      return { ...shell, pyramidCue: { kind: 'shell' } };
    }
    return { ...rest, pyramidCue: { kind: 'mandibles', point, radius } };
  }
  if (area.kind === 'line' && impactSound?.sound === tileSound.sound && impactSound.volume === tileSound.volume &&
      impactSound.limit === tileSound.limit && impactShake?.durationMs === tileShake.durationMs &&
      impactShake.magnitude === tileShake.magnitude) {
    const { impactSound: _sound, impactShake: _shake, ...rest } = task;
    return { ...rest, pyramidCue: { kind: 'goldTile', point: { x: area.x + area.radius / 2, y: area.y } } };
  }
  return task;
}

/** 在已驗證的快照副本展開版本 1 演出。執行器只讀取共用欄位。 */
export function restorePyramidCue(task: WarningTask): void {
  const cue = task.pyramidCue;
  if (!cue) return;
  delete task.pyramidCue;
  if (cue.kind === 'shell') {
    const { x, y, radius } = task.area;
    task.clearGuard = true;
    task.impactShake = shellShake;
    task.pointEffect = { fx: 'goldBurst', points: [{ x, y }], radius };
  } else if (cue.kind === 'goldTile') {
    task.impactSound = tileSound;
    task.impactShake = tileShake;
  } else {
    task.pointEffect = cue.kind === 'mandibles'
      ? { fx: 'goldBurst', points: [cue.point], radius: cue.radius }
      : { fx: 'blackBubble', points: cue.points, radius: cue.radius };
  }
}
