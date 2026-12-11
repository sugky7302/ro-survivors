import type { StageModule } from '../stage-module';

/** 在原生遭遇旗標開啟時使用獸人村的原生怪物波次。 */
export const orcVillageStage: StageModule = {
  id: 'orc_village',
  spawning: { nativeEncounterWaves: true },
};
