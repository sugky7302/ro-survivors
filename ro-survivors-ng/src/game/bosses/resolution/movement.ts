import type { BattleMapBounds } from '../../runtime/battle-input';
import { connectedWalkablePoints, nearestWalkablePoint, sweepGroundMotion } from '@engine';
import type { RuntimeMonster } from '../../spawning/wave-spawner';
import type { Point } from '../cast';
import type { Brain } from '../boss-state';

/** 將落點限制在場地邊界內。 */
export function clampToMap(bounds: BattleMapBounds, point: Point): Point {
  return {
    x: Math.max(24, Math.min(bounds.width - 24, point.x)),
    y: Math.max(24, Math.min(bounds.height - 24, point.y)),
  };
}

/** 目標不可通行時選擇最近的落點，若無落點則停在原地。 */
export function walkableLanding(bounds: BattleMapBounds, origin: Point, target: Point): Point {
  const point = clampToMap(bounds, target);
  const { isWalkable, width, height } = bounds;
  if (!isWalkable || isWalkable(point.x, point.y)) return point;
  const nearest = clampToMap(bounds, nearestWalkablePoint(isWalkable, width, height, point.x, point.y));
  return isWalkable(nearest.x, nearest.y) ? nearest : { x: origin.x, y: origin.y };
}

/** 將地面衝鋒限制在沿線可通過的範圍。 */
export function sweepDash(bounds: BattleMapBounds, from: Point, to: Point): Point {
  return sweepGroundMotion(bounds, from, to, false);
}

/** 依工作時間更新位置與高度。跳躍可以越過障礙，衝鋒會受地形限制。 */
export function advanceMotion(monster: RuntimeMonster, brain: Brain, bounds: BattleMapBounds, now: number): void {
  const motion = brain.motion;
  if (!motion || now < motion.start) return;
  if (motion.source?.dead) {
    brain.motion = undefined;
    return;
  }
  const progress = Math.min(1, (now - motion.start) / (motion.end - motion.start));
  const next = clampToMap(bounds, {
    x: motion.from.x + (motion.to.x - motion.from.x) * progress,
    y: motion.from.y + (motion.to.y - motion.from.y) * progress,
  });
  // 原作跳躍可越過地形，施放時先鎖定可落地位置。
  const point = motion.kind === 'jump' ? next : sweepDash(bounds, monster, next);
  monster.x = point.x;
  monster.y = point.y;
  brain.elevation = motion.kind === 'jump' && progress < 1 ? Math.sin(Math.PI * progress) * (motion.jumpHeight ?? 110) : 0;
  if (progress === 1) brain.motion = undefined;
}

/** 將首領面向鎖定座標。座標相同時保留原方向。 */
export function facePoint(monster: RuntimeMonster, point: Point): void {
  if (point.x === monster.x && point.y === monster.y) return;
  monster.facingX = point.x - monster.x;
  monster.facingY = point.y - monster.y;
}

/** 依既有亂數及可到達範圍找出瞬移位置。 */
export function blinkPoint(
  bounds: BattleMapBounds, aim: Point, rng: () => number, minRadius: number, maxRadius: number, attempts: number,
): Point {
  const { isWalkable, width, height } = bounds;
  const reachable = isWalkable && connectedWalkablePoints(isWalkable, width, height, aim.x, aim.y);
  let point = aim;
  for (let i = 0; i < attempts; i++) {
    const angle = rng() * Math.PI * 2;
    const radius = minRadius + rng() * (maxRadius - minRadius);
    const x = aim.x + Math.cos(angle) * radius;
    const y = aim.y + Math.sin(angle) * radius;
    if (x < 24 || x > width - 24 || y < 24 || y > height - 24 || (reachable && !reachable(x, y))) continue;
    point = { x, y };
    break;
  }
  return point;
}
