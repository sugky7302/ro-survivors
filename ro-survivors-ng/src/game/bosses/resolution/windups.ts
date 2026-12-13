import { groundChargeDistance } from '@engine';
import { enqueueBossAtom } from '../boss-atom-queue';
import { walkableLanding, facePoint } from './movement';
import { groundChargeMs } from './charges';
import { warnTreeAtom } from './warnings';
import type { ResolutionFrame, TaskByType, TaskHandlers } from './handlers';

/** 以瞄準當下的目標鎖定圓形預警。火雨會先安排火球落下。 */
function aimCircle(
  task: TaskByType['aim' | 'emberAim'], { brain, tree, host, battle }: ResolutionFrame,
): void {
  const { at } = task;
  const point = host.target() ?? task.fallback;
  const area = { kind: 'circle' as const, x: point.x + task.dx, y: point.y + task.dy, radius: task.radius };
  if (task.type === 'emberAim') {
    enqueueBossAtom(tree.queue, { type: 'ember', at: at + (task.windupMs - 520), handle: task.handle,
      target: { x: area.x, y: area.y }, offset: task.offset, height: task.height, radius: task.emberRadius });
  }
  warnTreeAtom(battle, brain, tree, host, {
    type: 'warn', at, handle: task.handle, area, windupMs: task.windupMs, multiplier: task.multiplier,
    fx: task.type === 'aim' ? task.fx ?? 'thunder' : task.first ? 'emberFirst' : 'emberNext', pose: false,
    fireMs: task.type === 'emberAim' ? task.fireMs : undefined,
    ...(task.type === 'aim' && task.onHit && { onHit: task.onHit }),
    ...(task.type === 'aim' && task.damageZone && { damageZone: task.damageZone }),
    ...(task.type === 'aim' && task.trueDamage !== undefined && { trueDamage: task.trueDamage }),
    skillKey: task.skillKey,
  });
}

/** 以當下目標鎖定扇形方向與命中特效。 */
function aimCone(
  task: TaskByType['blazeWindup' | 'coneWindup'], { monster, brain, tree, host, battle }: ResolutionFrame,
): void {
  const { at } = task;
  const target = host.target() ?? task.fallback;
  const dx = target.x - monster.x;
  const dy = target.y - monster.y;
  facePoint(monster, target);
  warnTreeAtom(battle, brain, tree, host, {
    type: 'warn', at, handle: task.handle, area: { kind: 'cone', x: monster.x, y: monster.y,
      angle: Math.atan2(dy, dx), halfAngle: task.halfAngle, radius: task.radius },
    windupMs: task.windupMs, multiplier: task.multiplier,
    ...(task.type === 'coneWindup' && task.onHit && { onHit: task.onHit }),
    fx: task.type === 'coneWindup' ? task.fx : 'blazeCone', pose: true, skillKey: task.skillKey,
  });
}

/** 按可通行距離鎖定衝鋒路線，保留各種軌跡的命中參數。 */
function prepareCharge(
  task: TaskByType['dustCharge' | 'chargeWindup'], { monster, brain, tree, host, battle }: ResolutionFrame,
): void {
  const { at } = task;
  const target = host.target() ?? task.fallback;
  const origin = { x: monster.x, y: monster.y };
  const angle = Math.atan2(target.y - origin.y, target.x - origin.x);
  const distance = groundChargeDistance(host.bounds, origin, angle, task.length);
  facePoint(monster, target);
  warnTreeAtom(battle, brain, tree, host, {
    type: 'warn', at, handle: task.handle, area: { kind: 'line', ...origin, angle, radius: distance, width: task.width },
    windupMs: task.windupMs, multiplier: task.multiplier, pose: true, skillKey: task.skillKey,
    ...(task.type === 'dustCharge' ? { fx: task.streak ? 'streakCharge' as const : 'dustCharge' as const } : {
      fx: 'groundCharge' as const, chargeTrail: { trail: task.trail, last: task.last },
      dash: {
        to: { x: origin.x + Math.cos(angle) * distance, y: origin.y + Math.sin(angle) * distance },
        durationMs: groundChargeMs,
      },
    }),
  });
}

export const windupHandlers = {
  /** 登記預警並將命中工作排回同一佇列。 */
  warn(task, { brain, tree, host, battle }) {
    warnTreeAtom(battle, brain, tree, host, task);
  },
  aim: aimCircle,
  emberAim: aimCircle,
  /** 鎖定噴射方向，將泡泡參數保留至命中時。 */
  bubbleWindup(task, { monster, brain, tree, host, battle }) {
    const { at } = task;
    const target = host.target() ?? task.fallback;
    const origin = { x: monster.x, y: monster.y };
    facePoint(monster, target);
    warnTreeAtom(battle, brain, tree, host, {
      type: 'warn', at, handle: task.handle, skillKey: task.skillKey,
      area: { kind: 'cone', ...origin, radius: task.radius,
        halfAngle: task.halfAngle, angle: Math.atan2(target.y - origin.y, target.x - origin.x) },
      windupMs: task.windupMs, multiplier: task.multiplier, fx: 'bubbleSpray', pose: true, spray: task.spray,
    });
  },
  blazeWindup: aimCone,
  coneWindup: aimCone,
  /** 依當下目標建立出土預警，並在命中前安排落金。 */
  excavate(task, { brain, tree, host, battle }) {
    const { at } = task;
    const target = host.target() ?? task.fallback;
    const area = { kind: 'circle' as const, ...target, radius: task.radius };
    if (task.gold) {
      enqueueBossAtom(tree.queue, { type: 'goldDrop', at: at + Math.max(0, task.windupMs - 520),
        handle: task.handle, area });
    }
    warnTreeAtom(battle, brain, tree, host, {
      type: 'warn', at, handle: task.handle, skillKey: task.skillKey, area, windupMs: task.windupMs,
      multiplier: task.multiplier, fx: task.gold ? 'goldExcavate' : 'quiet', pose: true, surfaceMs: task.surfaceMs,
    });
  },
  /** 鎖定可落地位置，使跳躍在預警結束時完成。 */
  jumpWindup(task, { monster, brain, tree, host, battle }) {
    const { at } = task;
    const target = host.target() ?? task.fallback;
    const landing = walkableLanding(host.bounds, monster, target);
    const flightMs = Math.min(420, task.windupMs * 0.45);
    const start = at + (task.windupMs - flightMs);
    facePoint(monster, landing);
    brain.motion = { from: { x: monster.x, y: monster.y }, to: landing, start, end: start + flightMs, kind: 'jump' };
    tree.motionHandle = task.handle;
    warnTreeAtom(battle, brain, tree, host, {
      type: 'warn', at, handle: task.handle, area: { kind: 'circle', ...landing, radius: task.radius },
      windupMs: task.windupMs, multiplier: task.multiplier, fx: task.fx, pose: true, skillKey: task.skillKey,
    });
  },
  dustCharge: prepareCharge,
  chargeWindup: prepareCharge,
} satisfies Partial<TaskHandlers>;
