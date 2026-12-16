import type { StoryStage } from '../rules';
import { BiolabStoryController } from './story-controller';
import { BIOLAB_STORY_BOSS_HP, BIOLAB_STORY_ID, BIOLAB_STORY_MAP_ID } from './story-data';

/** 研究所劇情：沿用原作的三場單挑，血量縮為遠征的十分之一。 */
export const biolabStoryStage: StoryStage = {
  id: BIOLAB_STORY_ID,
  story: {
    mapId: BIOLAB_STORY_MAP_ID,
    completionBossId: 'lab_blacksmith',
    bossHp: BIOLAB_STORY_BOSS_HP,
    create: (map, walkable) => new BiolabStoryController(map, walkable),
  },
};
