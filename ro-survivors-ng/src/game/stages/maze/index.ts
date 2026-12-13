import type { StageModule } from '../stage-module';

/** 在原生遭遇旗標開啟時使用迷宮的原生怪物波次。 */
export const mazeStage: StageModule = {
  id: 'maze',
  spawning: { nativeEncounterWaves: true },
};
