import { STAGE_VIEW_BGM } from '@web/adapters/audio/battle';
import { gameplayStages, createStageRegistry, type StageRegistry as Registry } from '@game/stages';
import { stageArt } from '../lib/battle-visuals';
import type { StageModule } from './stage-module';
export { createStageRegistry, resolveStageStory, resolveFestivalActivity } from '@game/stages';

/** 保留舊版查詢的預設回傳型別，讓場景可以取得演出工廠。 */
export type StageRegistry<Module extends Pick<StageModule, 'id' | 'aliases'> = StageModule> = Registry<Module>;

/** 使用同一份關卡清單，音樂與演出只在畫面端組合。 */
export const stageRegistry = createStageRegistry<StageModule>(
  gameplayStages.map(stage => {
    const bgm = STAGE_VIEW_BGM[stage.id];
    return { ...stage, ...stageArt(stage.id), ...(bgm ? { bgm } : {}) };
  }),
);
