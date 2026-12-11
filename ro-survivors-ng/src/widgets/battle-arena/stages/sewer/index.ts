import type { StageModule } from '../stage-module';
import { chooseSewerBossSpawn } from './spawning';

/** 下水道專屬的三隻塔羅同組入場位置。頭目招式及狂暴由共用模擬器處理。 */
export const sewerStage: StageModule = {
  id: 'sewer',
  bgm: 'sewer',
  spawning: { chooseBossSpawnPoint: chooseSewerBossSpawn },
};
