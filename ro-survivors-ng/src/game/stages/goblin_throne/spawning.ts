import type { BattleMapBounds } from '../../runtime/battle-input';
import { connectedWalkablePoints } from '@engine';
import type { StageHordeSpawnHost } from '../stage-module';
import { THRONE_CENTER, THRONE_RADIUS } from '../../bosses/goblin_throne/encounter';

/** 將可達性查詢綁在該次獸潮，所有牆邊落點沿用同一組連通區。 */
export function prepareThroneHordePoint(host: StageHordeSpawnHost, bounds: BattleMapBounds) {
  const reachable = bounds.isWalkable
    ? connectedWalkablePoints(bounds.isWalkable, bounds.width, bounds.height, host.playerX, host.playerY)
    : undefined;
  return (index: number, count: number) => throneHordePoint(index, count, host.rng, reachable);
}

/** 原作 `hordeAtWalls`：沿王座四邊排列，遇到障礙時朝中心內縮。 */
function throneHordePoint(
  index: number,
  count: number,
  rng: () => number,
  reachable?: BattleMapBounds['isWalkable'],
): { readonly x: number; readonly y: number } | undefined {
  const half = THRONE_RADIUS - 40;
  const distance = (index + rng() * 0.5) / count * 8 * half;
  const side = Math.min(3, Math.floor(distance / (2 * half)));
  const offset = distance - side * 2 * half - half;
  const sides = [[offset, -half], [half, offset], [-offset, half], [-half, -offset]] as const;
  const [dx, dy] = sides[side]!;
  let x = THRONE_CENTER.x + dx;
  let y = THRONE_CENTER.y + dy;
  for (let attempt = 0; attempt <= 4; attempt++) {
    if (!reachable || reachable(x, y)) return { x, y };
    x += (THRONE_CENTER.x - x) * 0.08;
    y += (THRONE_CENTER.y - y) * 0.08;
  }
  return undefined;
}
