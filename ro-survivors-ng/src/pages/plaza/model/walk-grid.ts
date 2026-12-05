/** 可行走格查詢與 nearestWalkable。來源：main-B5fPZH1M.js 的 `IT`（walk）類別
 *  `walkable(e,t){return this.mask[...]===1}` 與 `nearestWalkable(e,t){...}`。 */

export interface WalkGrid {
  readonly width: number;
  readonly height: number;
  /** 每格世界單位（原作 `ta=dt/2`=32）。 */
  readonly cellSize: number;
  readonly mask: Uint8Array;
}

/** 查詢某世界座標所在格是否可行走。 */
export function isWalkableCell(grid: WalkGrid, x: number, y: number): boolean {
  const cx = Math.floor(x / grid.cellSize);
  const cy = Math.floor(y / grid.cellSize);
  if (cx < 0 || cy < 0 || cx >= grid.width || cy >= grid.height) return false;
  return grid.mask[cy * grid.width + cx] !== 0;
}

/**
 * 找最近可行走格的格子中心（原作 nearestWalkable 的環狀搜尋）。
 * 若原座標可行走則原樣回傳；否則依曼哈頓環向外搜尋。
 */
export function nearestWalkableCell(grid: WalkGrid, x: number, y: number): { x: number; y: number } {
  if (isWalkableCell(grid, x, y)) return { x, y };
  const cx = Math.floor(x / grid.cellSize);
  const cy = Math.floor(y / grid.cellSize);
  const maxRadius = Math.max(grid.width, grid.height);
  for (let radius = 1; radius < maxRadius; radius += 1) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx >= 0 && ny >= 0 && nx < grid.width && ny < grid.height && grid.mask[ny * grid.width + nx] !== 0) {
          return { x: (nx + 0.5) * grid.cellSize, y: (ny + 0.5) * grid.cellSize };
        }
      }
    }
  }
  return { x, y };
}
