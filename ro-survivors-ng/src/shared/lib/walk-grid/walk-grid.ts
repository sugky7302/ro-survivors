/**
 * 可行走格查詢、nearestWalkable 與 pathTo 尋路。
 * 來源：main-B5fPZH1M.js 的 `IT`（walk）類別：
 * - `const ta=dt/2,ci=65535,Lr=...` @256374（cellSize=32、Uint16 上限、8 向）
 * - `cellOf` @256902、`walkable` @258234、`nearestWalkable` @258801
 * - `lineClear` @259615、`pathTo` @259779
 */

export interface WalkGrid {
  readonly width: number;
  readonly height: number;
  /** 每格世界單位（原作 `ta=dt/2`=32）。 */
  readonly cellSize: number;
  readonly mask: Uint8Array;
  /** 世界座標原點偏移（預設 0；地圖置中時為 terrain 的 mapOffset）。 */
  readonly originX?: number;
  readonly originY?: number;
}

/** 路徑點抵達距離（原作 `<6` shift 下一點）。 */
export const WAYPOINT_ARRIVE_RADIUS = 6;

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** 移除距離 < 6 的路徑點（原作 while 迴圈 shift）；回傳剩餘路徑與是否已抵達。 */
export function advanceClickPath(
  player: Point,
  path: readonly Point[],
): { waypoints: Point[]; arrived: boolean } {
  let remaining = [...path];
  while (
    remaining.length > 0 &&
    Math.hypot(remaining[0].x - player.x, remaining[0].y - player.y) < WAYPOINT_ARRIVE_RADIUS
  ) {
    remaining = remaining.slice(1);
  }
  return { waypoints: remaining, arrived: remaining.length === 0 };
}

/** 原作 `ci=65535`（Uint16Array 的「未走訪」）。 */
const UNREACHABLE = 65535;

/** 原作 `Lr`：8 向鄰居（先正再斜）。 */
const NEIGHBORS: ReadonlyArray<readonly [number, number]> = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
];

/** 世界座標 → 格索引；出界回 -1（原作 `cellOf`，已扣 origin）。 */
export function cellIndexOf(grid: WalkGrid, x: number, y: number): number {
  const ox = grid.originX ?? 0;
  const oy = grid.originY ?? 0;
  const cx = Math.floor((x - ox) / grid.cellSize);
  const cy = Math.floor((y - oy) / grid.cellSize);
  if (cx < 0 || cy < 0 || cx >= grid.width || cy >= grid.height) return -1;
  return cy * grid.width + cx;
}

/** 格索引 → 格中心世界座標（原作 `(l+.5)*ta`，已加 origin）。 */
export function cellCenter(grid: WalkGrid, cell: number): { x: number; y: number } {
  const ox = grid.originX ?? 0;
  const oy = grid.originY ?? 0;
  const cx = cell % grid.width;
  const cy = (cell - cx) / grid.width;
  return { x: ox + (cx + 0.5) * grid.cellSize, y: oy + (cy + 0.5) * grid.cellSize };
}

/** 查詢某世界座標所在格是否可行走。 */
export function isWalkableCell(grid: WalkGrid, x: number, y: number): boolean {
  const cell = cellIndexOf(grid, x, y);
  return cell >= 0 && grid.mask[cell] !== 0;
}

/**
 * 找最近可行走格的格子中心（原作 `nearestWalkable` 的環狀搜尋）。
 * 若原座標可行走則原樣回傳；否則依曼哈頓環向外搜尋。
 */
export function nearestWalkableCell(grid: WalkGrid, x: number, y: number): { x: number; y: number } {
  if (isWalkableCell(grid, x, y)) return { x, y };
  const ox = grid.originX ?? 0;
  const oy = grid.originY ?? 0;
  const cx = Math.floor((x - ox) / grid.cellSize);
  const cy = Math.floor((y - oy) / grid.cellSize);
  const maxRadius = Math.max(grid.width, grid.height);
  for (let radius = 1; radius < maxRadius; radius += 1) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx >= 0 && ny >= 0 && nx < grid.width && ny < grid.height && grid.mask[ny * grid.width + nx] !== 0) {
          return { x: ox + (nx + 0.5) * grid.cellSize, y: oy + (ny + 0.5) * grid.cellSize };
        }
      }
    }
  }
  return { x, y };
}

/** 行走格大小與原點，供世界座標的碰撞查詢使用。 */
export type WalkCellGeometry = Pick<WalkGrid, 'cellSize' | 'originX' | 'originY'>;

const DEFAULT_WALK_CELLS: WalkCellGeometry = { cellSize: 32 };

/** 斜向穿越行走格時，終點與兩側正交格都須可走。 */
export function canWalkStep(
  walkable: (x: number, y: number) => boolean,
  x: number, y: number, nextX: number, nextY: number,
  cells = DEFAULT_WALK_CELLS,
): boolean {
  if (!walkable(nextX, nextY)) return false;
  const { cellSize, originX = 0, originY = 0 } = cells;
  return Math.floor((x - originX) / cellSize) === Math.floor((nextX - originX) / cellSize)
    || Math.floor((y - originY) / cellSize) === Math.floor((nextY - originY) / cellSize)
    || (walkable(nextX, y) && walkable(x, nextY));
}

/** 沿直線每三分之一格檢查視線，並禁止經過封閉的牆角。 */
export function clearWalkableSegment(
  walkable: (x: number, y: number) => boolean,
  x1: number, y1: number, x2: number, y2: number,
  cells = DEFAULT_WALK_CELLS,
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (cells.cellSize / 3)));
  let x = x1;
  let y = y1;
  for (let i = 1; i <= steps; i++) {
    const upTo = i / steps;
    const nextX = x1 + dx * upTo;
    const nextY = y1 + dy * upTo;
    if (!canWalkStep(walkable, x, y, nextX, nextY, cells)) return false;
    x = nextX;
    y = nextY;
  }
  return true;
}

/** 檢查行走格上的直線，用於尋路和路徑平滑。 */
export function lineClear(grid: WalkGrid, x1: number, y1: number, x2: number, y2: number): boolean {
  return clearWalkableSegment((x, y) => isWalkableCell(grid, x, y), x1, y1, x2, y2, grid);
}

/** 判斷斜向移動是否被兩側正格阻擋（原作 `$&&C&&(!c[M*r+L]||!c[T*r+k])`）。 */
function diagonalBlocked(
  grid: WalkGrid,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): boolean {
  if (dx === 0 || dy === 0) return false;
  return grid.mask[cy * grid.width + (cx + dx)] === 0 || grid.mask[(cy + dy) * grid.width + cx] === 0;
}

/**
 * 原作 `pathTo`：8 向 BFS（不穿角）+ 貪婪回溯 + 視線平滑。
 * 起終點皆需在格內且終點可行走；直線可達時回傳單一路徑點。
 * 找不到路徑回傳 null。
 */
export function pathTo(
  grid: WalkGrid,
  startX: number,
  startY: number,
  endX: number,
  endY: number,
): ReadonlyArray<{ readonly x: number; readonly y: number }> | null {
  const start = cellIndexOf(grid, startX, startY);
  const end = cellIndexOf(grid, endX, endY);
  if (start < 0 || end < 0 || grid.mask[end] === 0) return null;
  if (lineClear(grid, startX, startY, endX, endY)) return [{ x: endX, y: endY }];

  const { width, height, mask } = grid;
  const total = width * height;
  const dist = new Uint16Array(total);
  dist.fill(UNREACHABLE);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  dist[end] = 0;
  queue[tail++] = end;

  while (head < tail && dist[start] === UNREACHABLE) {
    const cell = queue[head++];
    const cx = cell % width;
    const cy = (cell - cx) / width;
    const next = dist[cell] + 1;
    for (const [dx, dy] of NEIGHBORS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const q = ny * width + nx;
      if (mask[q] === 0 || dist[q] <= next) continue;
      if (diagonalBlocked(grid, cx, cy, dx, dy)) continue;
      dist[q] = next;
      queue[tail++] = q;
    }
  }

  if (dist[start] === UNREACHABLE) return null;

  // 貪婪回溯：從起點沿 dist 遞減收集格中心。
  const cells: number[] = [];
  let cur = start;
  while (cur !== end) {
    const cx = cur % width;
    const cy = (cur - cx) / width;
    let best = cur;
    for (const [dx, dy] of NEIGHBORS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const q = ny * width + nx;
      if (mask[q] === 0 || dist[q] >= dist[best]) continue;
      if (diagonalBlocked(grid, cx, cy, dx, dy)) continue;
      best = q;
    }
    if (best === cur) break;
    cur = best;
    cells.push(cur);
  }

  const points = cells.map((cell) => cellCenter(grid, cell));
  if (points.length > 0) points[points.length - 1] = { x: endX, y: endY };

  // 視線平滑：從目前點往後找最遠可見的 waypoint。
  const result: Array<{ x: number; y: number }> = [];
  let base = { x: startX, y: startY };
  let v = 0;
  while (v < points.length) {
    let x = points.length - 1;
    while (x > v && !lineClear(grid, base.x, base.y, points[x].x, points[x].y)) x -= 1;
    result.push(points[x]);
    base = points[x];
    v = x + 1;
  }
  return result;
}
