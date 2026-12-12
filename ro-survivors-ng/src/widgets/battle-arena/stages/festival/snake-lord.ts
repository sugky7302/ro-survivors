import type { Point } from '../../model/boss-runtime/cast';

/** 從墨跡的起點沿指定方向取樣。 */
export function inkOffset(origin: Point, angle: number, distance: number): Point {
  return { x: origin.x + Math.cos(angle) * distance, y: origin.y + Math.sin(angle) * distance };
}

/** 以相同的二次曲線建立預警、筆尖及殘墨使用的路徑。 */
export function inkBezier(from: Point, control: Point, to: Point, count: number): Point[] {
  return Array.from({ length: count + 1 }, (_, i) => {
    const t = i / count;
    const u = 1 - t;
    return {
      x: u * u * from.x + 2 * u * t * control.x + t * t * to.x,
      y: u * u * from.y + 2 * u * t * control.y + t * t * to.y,
    };
  });
}
