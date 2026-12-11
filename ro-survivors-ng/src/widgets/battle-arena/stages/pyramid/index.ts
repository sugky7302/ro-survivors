import type { StageModule } from '../stage-module';
import { PYRAMID_BOSS_IMPACT_SPRITE } from './attacks';
import { pyramidMobStats } from './spawning';

/** 集中金字塔的原生怪物爬升、圖騰、續玩與專屬演出。 */
export const pyramidStage: StageModule = {
  id: 'pyramid',
  spawning: {
    connectedToStart: true,
    keepMobsForMvp: true,
    scaleMonster: pyramidMobStats,
    separateTotemPulses: true,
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
  mapFirePoints: true,
  bossEffectSprites: [PYRAMID_BOSS_IMPACT_SPRITE],
};
