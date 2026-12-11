import type { Point } from './cast';
import { goblinDirection, offset } from './goblin-attacks';

/**
 * 依施放時的位置及亂數建立五段連跳。每段以之前的可落地座標起算。
 */
export function springHopLandings(
  origin: Point, aim: Point, rng: () => number, safe: (point: Point) => Point,
): readonly Point[] {
  const base = goblinDirection(origin, aim);
  const stride = Math.max(80, Math.min(170, Math.hypot(aim.x - origin.x, aim.y - origin.y) * 1.15 / 5));
  const side = rng() < 0.5 ? -1 : 1;
  const points: Point[] = [];
  let previous = origin;
  for (let i = 0; i < 5; i++) {
    previous = safe(offset(previous, base + side * (0.8 - 0.4 * i), stride));
    points.push(previous);
  }
  return points;
}
