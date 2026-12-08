/** 尋找最近可行走點（原作 `walk.nearestWalkable`）。
 * 來源：main-B5fPZH1M.js 的 walk 類別
 * `nearestWalkable(e,t){if(this.walkable(e,t))return[e,t];const s=Math.floor(e/ta),n=Math.floor(t/ta);
 *  for(let o=1;o<Math.max(this.w,this.h);o++)for(let i=-o;i<=o;i++)for(let r=-o;r<=o;r++){
 *  if(Math.max(Math.abs(r),Math.abs(i))!==o)continue;const l=s+r,c=n+i;
 *  if(l>=0&&c>=0&&l<this.w&&c<this.h&&this.mask[c*this.w+l])return[(l+.5)*ta,(c+.5)*ta]}return[e,t]}`。
 *
 * 原作格邊長 `ta=dt/2`（世界格 dt=64，故 ta=32）。本函式用連續 `isWalkable` 查詢替代 mask，
 * 依曼哈頓環（Chebyshev 外圈）向外搜尋，回傳第一個可行走格的格子中心。
 */

import { canWalkStep, clearWalkableSegment, type Point, type WalkCellGeometry } from '@shared/lib/walk-grid';
import type { BattleMapBounds } from './battle-state';

export const NEAREST_WALKABLE_CELL = 32;

/** 原作 walk.lineClear 每三分之一行走格檢查一次，包含終點。 */
export function hasWalkableLine(
  isWalkable: BattleMapBounds['isWalkable'],
  fromX: number, fromY: number, toX: number, toY: number,
  cells?: WalkCellGeometry,
): boolean {
  return !isWalkable || clearWalkableSegment(isWalkable, fromX, fromY, toX, toY, cells);
}

/** 逐段解析地面位移。一般步行沿牆滑動，拉扯在第一道障礙前停下。 */
export function sweepGroundMotion(bounds: BattleMapBounds, from: Point, to: Point, slide: boolean): Point {
  const { isWalkable, walkCells } = bounds;
  if (!isWalkable) return to;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / ((walkCells?.cellSize ?? NEAREST_WALKABLE_CELL) / 4)));
  let { x, y } = from;
  for (let i = 0; i < steps; i++) {
    const nextX = x + dx / steps;
    const nextY = y + dy / steps;
    if (canWalkStep(isWalkable, x, y, nextX, nextY, walkCells)) {
      x = nextX;
      y = nextY;
    } else if (slide && dx !== 0 && isWalkable(nextX, y)) {
      x = nextX;
    } else if (slide && dy !== 0 && isWalkable(x, nextY)) {
      y = nextY;
    } else {
      break;
    }
  }
  return { x, y };
}

/** 原作 pyramidChargeDistance 以八個世界單位前進，決定警示與衝鋒可到達的距離。 */
export function groundChargeDistance(bounds: BattleMapBounds, from: Point, angle: number, requested: number): number {
  const { isWalkable, walkCells } = bounds;
  if (!isWalkable) return requested;
  if (!Number.isFinite(requested) || requested <= 0 || !Number.isFinite(angle)) return 0;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let distance = 0;
  let { x, y } = from;
  while (distance < requested) {
    const next = Math.min(requested, distance + (walkCells?.cellSize ?? NEAREST_WALKABLE_CELL) / 4);
    const nextX = from.x + dx * next;
    const nextY = from.y + dy * next;
    if (nextX <= 0 || nextX >= bounds.width || nextY <= 0 || nextY >= bounds.height
      || !canWalkStep(isWalkable, x, y, nextX, nextY, walkCells)) break;
    distance = next;
    x = nextX;
    y = nextY;
  }
  return distance;
}

/** 原作 walk.reachable。從玩家所在格查詢候選落點是否在相連的可行走區。 */
export function connectedWalkablePoints(
  isWalkable: (x: number, y: number) => boolean,
  width: number,
  height: number,
  fromX: number,
  fromY: number,
): (x: number, y: number) => boolean {
  const size = NEAREST_WALKABLE_CELL;
  const columns = Math.ceil(width / size);
  const rows = Math.ceil(height / size);
  const visited = new Uint8Array(columns * rows);
  const queue: number[] = [];
  let head = 0;
  const from = Math.floor(fromY / size) * columns + Math.floor(fromX / size);
  visited[from] = 1;
  queue.push(from);

  return (x, y) => {
    if (!isWalkable(x, y)) return false;
    if (hasWalkableLine(isWalkable, fromX, fromY, x, y)) return true;
    const target = Math.floor(y / size) * columns + Math.floor(x / size);
    while (!visited[target] && head < queue.length) {
      const cell = queue[head++]!;
      const column = cell % columns;
      const row = Math.floor(cell / columns);
      // 原作禁止對角穿牆。用四連通格檢查同一片可行走區。
      for (const [nextColumn, nextRow] of [[column - 1, row], [column + 1, row], [column, row - 1], [column, row + 1]] as const) {
        if (nextColumn < 0 || nextColumn >= columns || nextRow < 0 || nextRow >= rows) continue;
        const next = nextRow * columns + nextColumn;
        if (visited[next] || !isWalkable((nextColumn + 0.5) * size, (nextRow + 0.5) * size)) continue;
        visited[next] = 1;
        queue.push(next);
      }
    }
    return Boolean(visited[target]);
  };
}

/** 從阻擋格向外尋找最近的可行走格中心。 */
export function nearestWalkablePoint(
  isWalkable: (x: number, y: number) => boolean,
  width: number,
  height: number,
  x: number,
  y: number,
  cellSize: number = NEAREST_WALKABLE_CELL,
): { readonly x: number; readonly y: number } {
  if (isWalkable(x, y)) return { x, y };
  const cx = Math.floor(x / cellSize);
  const cy = Math.floor(y / cellSize);
  const gridW = Math.max(1, Math.ceil(width / cellSize));
  const gridH = Math.max(1, Math.ceil(height / cellSize));
  for (let radius = 1; radius < Math.max(gridW, gridH); radius += 1) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= gridW || ny >= gridH) continue;
        const px = (nx + 0.5) * cellSize;
        const py = (ny + 0.5) * cellSize;
        if (isWalkable(px, py)) return { x: px, y: py };
      }
    }
  }
  return { x, y };
}
