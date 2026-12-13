import type { StageModule } from '../stage-module';
import { THRONE_FINAL_AT_MS, THRONE_PERCH } from '../../bosses/goblin_throne/encounter';
import { prepareThroneHordePoint } from './spawning';

/** 登錄王座的延遲計時、首領出生點與牆邊獸潮。 */
export const goblinThroneStage: StageModule = {
  id: 'goblin_throne',
  encounter: {
    deferredMvpClock: { bossId: 'goblin_king_t', earliestDeadlineSec: THRONE_FINAL_AT_MS / 1000 },
  },
  spawning: {
    chooseBossSpawnPoint: (bossId) => bossId === 'goblin_king_t' ? THRONE_PERCH : undefined,
    prepareHordePoint: prepareThroneHordePoint,
  },
};
