import type { StageModule } from '../stage-module';
import { CastleEliteFightView } from './castle-elite-fight-view';
import { castleEncounter } from './encounter';
import { CastleStoryController } from './story-controller';
import { CASTLE_MAP_ID, CASTLE_STAGE_ID } from './story-data';

/** 以現有城堡資料驅動劇情、過場效果與存檔恢復。 */
export const prtCastleStage: StageModule = {
  id: CASTLE_STAGE_ID,
  story: {
    mapId: CASTLE_MAP_ID,
    completionBossId: 'high_orc',
    create: (map, walkable) => new CastleStoryController(map, walkable),
  },
  encounter: castleEncounter,
  view: ({ scene, manifest, loadPaperdoll, heightAt }) => new CastleEliteFightView(scene, manifest, loadPaperdoll, heightAt),
  snapshot: {
    restoreStory: (story, snapshot, state) => {
      if (story instanceof CastleStoryController) story.restore(snapshot, state);
    },
  },
};
