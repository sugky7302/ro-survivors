import type { BossAtomHost } from '../../model/boss-runtime/boss-atom-queue';
import type { Point } from '../../model/boss-runtime/cast';
import { goblinDirection, offset } from '../../model/boss-runtime/goblin-attacks';

/**
 * 依施放時的位置及亂數建立五段連跳。每段以之前的可落地座標起算。
 */
function springHopLandings(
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

/** 依同一施放柄排定年兔的五個落點與最後姿勢。 */
export function startSpringHops(context: BossAtomHost): void {
  const { handle, now, source, target, rng, safe } = context;
  const points = springHopLandings(source, target, rng, safe);
  for (const [index, point] of points.entries()) {
    context.enqueue({ type: 'warn', handle, at: now + index * 120,
      area: { kind: 'circle', ...point, radius: 95 }, windupMs: 900 + index * 200,
      multiplier: 1.8, fx: index === 0 ? 'dust' : 'silentDust', pose: false });
    context.enqueue({ type: 'hop', handle, at: now + 580 + index * 320, to: point, durationMs: 320, height: 70 });
  }
  context.enqueue({ type: 'pose', handle, at: now + 2180 });
}
