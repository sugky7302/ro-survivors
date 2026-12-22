import { festivalActivity, festivalRareHooks, type FestivalActivity } from '../modes/festival';
import { deepTideRiftStage } from './deep_tide_rift/stage';
import { sewerStage } from './sewer';
import { toyFactoryStage } from './toy_factory';
import { byalanStage } from './byalan';
import { payonStage } from './payon';
import { payonCaveStage } from './payon_cave';
import { geffenStage } from './geffen';
import { mazeStage } from './maze';
import { orcVillageStage } from './orc_village';
import { goblinCampStage } from './goblin_camp';
import { goblinThroneStage } from './goblin_throne';
import { pyramidStage } from './pyramid';
import { louyangStage } from './louyang';
import type { StageModule } from './stage-module';
import { createStageRegistry, storyStages } from './registry';

export { resolveStageStory } from './registry';

/** 註冊一般、劇情與特殊模式。保留沒有專屬行為的入口及原生波次回退。 */
export const gameplayStages: readonly StageModule[] = [
  ...storyStages,
  { id: 'prontera', spawning: { nativeEncounterWaves: true } },
  { id: 'endless', spawning: { nativeEncounterWaves: true } },
  { id: 'geffen_dungeon', spawning: { nativeEncounterWaves: true } },
  { id: 'clock_tower', spawning: { nativeEncounterWaves: true } },
  { id: 'gl_knt01', spawning: { nativeEncounterWaves: true } },
  { id: 'gl_prison1', spawning: { nativeEncounterWaves: true } },
  { id: 'biolab_b1', spawning: { nativeEncounterWaves: true } },
  { id: 'ant_nest', spawning: { nativeEncounterWaves: true } },
  { id: 'mvp_arena', spawning: { nativeEncounterWaves: true } },
  sewerStage,
  deepTideRiftStage,
  toyFactoryStage,
  byalanStage,
  payonStage,
  payonCaveStage,
  geffenStage,
  mazeStage,
  orcVillageStage,
  goblinCampStage,
  goblinThroneStage,
  pyramidStage,
  louyangStage,
  { id: 'snow_festival' },
];

export const stageRegistry = createStageRegistry(gameplayStages);

/** 場地可以掛接同一節慶首領執行器，並獨立開啟稀有首領儀式。 */
const festivalStages = createStageRegistry<Pick<StageModule, 'id'> & { readonly activity: FestivalActivity }>([
  { id: 'snow_festival', activity: { ...festivalActivity, rare: festivalRareHooks } },
  { id: 'louyang', activity: { ...festivalActivity, rare: festivalRareHooks } },
  { id: 'mvp_arena', activity: festivalActivity },
  { id: 'endless', activity: festivalActivity },
]);

/** 查詢場地的節慶掛接。查無場地時，首領仍可透過招式本身執行節慶原子。 */
export function resolveFestivalActivity(stageId: string | undefined): FestivalActivity | undefined {
  return stageId === undefined ? undefined : festivalStages.resolve(stageId)?.activity;
}
