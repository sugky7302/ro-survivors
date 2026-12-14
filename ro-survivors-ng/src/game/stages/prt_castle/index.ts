import { canAwaken, isAwakened } from '../../characters/character-growth.rules';
import type { StoryStage } from '../rules';
import { castleEncounter } from './encounter';
import { CastleStoryController } from './story-controller';
import { CASTLE_MAP_ID, CASTLE_STAGE_ID } from './story-data';

/** 以現有城堡資料驅動劇情、過場效果與存檔恢復。 */
export const prtCastleStage: StoryStage = {
  id: CASTLE_STAGE_ID,
  story: {
    mapId: CASTLE_MAP_ID,
    completionBossId: 'high_orc',
    create: (map, walkable, _grid, hero) => new CastleStoryController(map, walkable, canAwaken(hero) && !isAwakened(hero)),
  },
  encounter: castleEncounter,
  snapshot: {
    restoreStory: (story, snapshot, state) => {
      if (story instanceof CastleStoryController) story.restore(snapshot, state);
    },
  },
};
