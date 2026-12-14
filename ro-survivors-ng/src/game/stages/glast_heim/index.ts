import type { StoryStage } from '../rules';
import { rescueBoss } from './rescue-route';
import { GlastRescueController } from './story-controller';

/** 教堂墓地共用場景。只有救援建立劇情演員和限時決鬥。 */
export const glastHeimStage: StoryStage = {
  id: 'glast_heim',
  aliases: ['glast_rescue'],
  story: {
    entryId: 'glast_rescue', mapId: 'gl_chyard', bossHp: { dark_lord: rescueBoss.hp },
    duelDamage: { dark_lord: rescueBoss.damage },
    create: (map, walkable, grid) => new GlastRescueController(map, walkable, grid),
  },
  snapshot: {
    /** 保留單局已還原的首領，只復原對應的護送與對話階段。 */
    restoreStory(controller, snapshot, state) {
      if (controller instanceof GlastRescueController && snapshot.glastRoute) {
        controller.restore(snapshot.glastRoute, state.wave.elapsedMs);
      }
    },
  },
};
