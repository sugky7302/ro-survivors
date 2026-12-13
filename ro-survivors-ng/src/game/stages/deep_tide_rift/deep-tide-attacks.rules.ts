import type { SkillPoint as Point } from '../../combat/hit';

/** 以正向距離和橫向距離計算潮波及潮柱的位置。 */
export function offsetTidePoint(origin: Point, angle: number, forward: number, across = 0): Point {
  return {
    x: origin.x + Math.cos(angle) * forward - Math.sin(angle) * across,
    y: origin.y + Math.sin(angle) * forward + Math.cos(angle) * across,
  };
}
