import type { StageMinimapArea } from '@widgets/battle-arena';

/** 世界座標 → 小地圖格座標（未取整數，原作 `l=n.x/dt*2, c=n.y/dt*2`）。 */
export function minimapGridCoord(
  x: number,
  y: number,
  cellSize: number,
): { readonly l: number; readonly c: number } {
  return { l: (x * 2) / cellSize, c: (y * 2) / cellSize };
}

/** 找出所在區域（原作 `mapAreas.find(F=>l>=F.x0&&l<F.x1&&c>=F.y0&&c<F.y1)`）。 */
export function minimapFindArea(l: number, c: number, areas: readonly StageMinimapArea[]): StageMinimapArea | undefined {
  return areas.find((area) => l >= area.x0 && l < area.x1 && c >= area.y0 && c < area.y1);
}

/** 區域相對座標（原作 `f=floor(l-x0)`、`g=floor(y1-c)`）。無區域時 x0=0、y1=整圖高格數。 */
export function minimapAreaCoord(
  l: number,
  c: number,
  area: { readonly x0: number; readonly y1: number },
): { readonly x: number; readonly y: number } {
  return { x: Math.floor(l - area.x0), y: Math.floor(area.y1 - c) };
}
