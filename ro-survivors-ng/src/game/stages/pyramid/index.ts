import type { StageModule } from '../stage-module';
import { tickPyramidTotems } from './modifiers';
import { pyramidMobStats } from './spawning';

/** 集中金字塔的原生怪物爬升、圖騰與續玩規則。 */
export const pyramidStage: StageModule = {
  id: 'pyramid',
  spawning: {
    connectedToStart: true,
    keepMobsForMvp: true,
    scaleMonster: pyramidMobStats,
    tickTotems: tickPyramidTotems,
  },
  encounter: {
    mapSummonId: (bossId, minionId) => bossId === 'osiris' && minionId === 'zombie' ? 'mummy' : minionId,
  },
  expedition: {
    nativeCombatSnapshot: true,
    clearMobsOnVictory: true,
    continueLevelPickerAfterDeity: true,
    scaleSummonGems: true,
  },
};
