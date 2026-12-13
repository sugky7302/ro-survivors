import type { StageMinimapArea } from '../rules';

/** 沉船劇情的區域以地圖格為單位，供小地圖依玩家位置選擇名稱。 */
export const SUNKEN_STORY_AREAS: readonly StageMinimapArea[] = [
  { nameKey: 'stage.sunkenStory.floor1', x0: 0, y0: 0, x1: 200, y1: 200 },
  { nameKey: 'stage.sunkenStory.floor2', x0: 200, y0: 0, x1: 400, y1: 200 },
  { nameKey: 'stage.sunkenStory.island', x0: 400, y0: 0, x1: 540, y1: 140 },
];
