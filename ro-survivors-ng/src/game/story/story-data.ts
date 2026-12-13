import type { Point } from '@engine';

/** 地圖尺寸以完整地格計算，劇情座標則以半格標記。 */
export const CELL_SIZE = 64;

/** 劇情角色與傳送點使用的世界座標。 */
export type StoryPoint = Point;
/** 素材地圖的格座標，允許小數。 */
export type Cell = readonly [number, number];

/** 將劇情標記的半格座標換算為世界座標。 */
export function storyPoint([x, y]: Cell): StoryPoint {
  return { x: x * CELL_SIZE / 2, y: y * CELL_SIZE / 2 };
}

/** 計算玩家與劇情觸發點之間的直線距離。 */
export function distance(left: StoryPoint, right: StoryPoint): number {
  return Math.hypot(left.x - right.x, left.y - right.y);
}
