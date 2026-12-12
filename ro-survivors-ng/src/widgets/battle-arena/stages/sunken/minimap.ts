import type { StageMinimapArea } from '../stage-module';

/** 原作 sunken_story 的區域（soul_linker-JI7_ZzFw.js @2692267 的 `areas`）。
 *  座標為格單位（`l=x/dt*2`、`c=y/dt*2`，dt=世界格）。 */
export const SUNKEN_STORY_AREAS: readonly StageMinimapArea[] = [
  { nameKey: 'stage.sunkenStory.floor1', x0: 0, y0: 0, x1: 200, y1: 200 },
  { nameKey: 'stage.sunkenStory.floor2', x0: 200, y0: 0, x1: 400, y1: 200 },
  { nameKey: 'stage.sunkenStory.island', x0: 400, y0: 0, x1: 540, y1: 140 },
];
