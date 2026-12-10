import type { BattleBossArea } from '../battle-state';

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
