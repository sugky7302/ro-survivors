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

export const NEAREST_WALKABLE_CELL = 32;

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
