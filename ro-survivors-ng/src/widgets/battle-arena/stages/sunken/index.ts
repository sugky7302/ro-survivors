import type { StageModule } from '../stage-module';
import { SUNKEN_STORY_AREAS } from './minimap';
import { SunkenStoryController } from './story-controller';
import { STORY_BOSS_HP } from './story-data';
import { SunkenStoryView } from './story-view';

const STORY_ID = 'sunken_story';

/** 沉船的一般戰鬥與劇情共用關卡模組，各自保留原本的入口 ID。 */
export const sunkenStage: StageModule = {
  id: 'sunken',
  aliases: [STORY_ID],
  bgm: 'sunken',
  view: (host) => new SunkenStoryView(host),
  story: {
    entryId: STORY_ID,
    mapId: 'sunken',
    bossHp: STORY_BOSS_HP,
    minimapAreas: SUNKEN_STORY_AREAS,
    create: (map, walkable) => new SunkenStoryController(map, walkable),
  },
};
