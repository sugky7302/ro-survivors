import type { Point } from './cast';
import type { BattleBossArea } from '../events/combat';

const PLAYER_PADDING = 10;

/** 以角色半徑容差計算區域命中。環形缺口保留其完整的安全角度。 */
export function isInsideBossArea(area: BattleBossArea, x: number, y: number): boolean {
  const dx = x - area.x;
  const dy = y - area.y;
  const distance = Math.hypot(dx, dy);
  if (area.kind === 'circle') return distance < area.radius + PLAYER_PADDING;
  if (area.kind === 'ring') {
    if (area.gap) {
      const delta = Math.atan2(dy, dx) - area.gap.angle;
      if (Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) <= area.gap.width / 2) return false;
    }
    return distance < area.radius + PLAYER_PADDING && distance > area.innerRadius - PLAYER_PADDING;
  }

  const cos = Math.cos(area.angle);
  const sin = Math.sin(area.angle);
  const along = dx * cos + dy * sin;
  const across = dy * cos - dx * sin;
  if (area.kind === 'line') {
    return along > -PLAYER_PADDING && along < area.radius + PLAYER_PADDING
      && Math.abs(across) < area.width / 2 + PLAYER_PADDING;
  }
  return distance <= area.radius + PLAYER_PADDING
    && (distance < 2 * PLAYER_PADDING
      || Math.abs(Math.atan2(across, along)) < area.halfAngle + PLAYER_PADDING / distance);
}

/** 沿指定角度偏移地面座標。 */
export function fieldOffset(point: Point, angle: number, distance: number): Point {
  return { x: point.x + Math.cos(angle) * distance, y: point.y + Math.sin(angle) * distance };
}

/** 由來源指向目標的角度。 */
export function fieldAngle(from: Point, to: Point): number {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

/** 建立圓形地面區域。 */
export function fieldCircle(point: Point, radius: number): Extract<BattleBossArea, { kind: 'circle' }> {
  // 呼叫端可直接傳入魔物。快照只保存圓心，不能把整隻魔物展開到區域物件。
  return { kind: 'circle', x: point.x, y: point.y, radius };
}

/** 建立從起點沿方向延伸的地面預警。 */
export function fieldLine(origin: Point, angle: number, radius: number, width: number): Extract<BattleBossArea, { kind: 'line' }> {
  return { kind: 'line', ...origin, angle, radius, width };
}

/** 建立指定中心、方向和半角的地面預警。 */
export function fieldCone(origin: Point, angle: number, radius: number, halfAngle: number): Extract<BattleBossArea, { kind: 'cone' }> {
  return { kind: 'cone', ...origin, angle, radius, halfAngle };
}
