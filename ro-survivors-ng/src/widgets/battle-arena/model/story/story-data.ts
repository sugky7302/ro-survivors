/** 戰場世界座標。 */
export type StoryPoint = { readonly x: number; readonly y: number };
/** 地圖格座標，可使用半格。 */
export type Cell = readonly [number, number];

export const storyPoint = ([x, y]: Cell): StoryPoint => ({ x: x * 32, y: y * 32 });
export const distance = (left: StoryPoint, right: StoryPoint): number => Math.hypot(left.x - right.x, left.y - right.y);
