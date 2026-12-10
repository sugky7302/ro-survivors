export type {
  SpecialStageDefinition,
  StageBossSpawn,
  StageDefinition,
  StageRamp,
  StageSecretUnlock,
  StageTier,
  StageWaveDefinition,
} from './model/stages.schema';
export type { StageUnlockProgressInput, StageUnlockStatus } from './model/types';

export {
  MVP_SUBSTITUTES,
  SPECIAL_STAGES,
  STAGES,
  STAGES_SEEN_KEY_PREFIX,
} from './model/stage-catalog';

export {
  evaluateStageUnlock,
  evaluateStageUnlockById,
  findSecretJobStage,
  getSpecialStageById,
  getStageById,
  getStageDisplayName,
  getStageEncounters,
  getStageIndexById,
  getStageMaxLevel,
  getStageTier,
  getStagesSeenStorageKey,
  hasDefeatedMvp,
  listSpecialStageBosses,
  listStages,
  normalizeSeenStages,
  stageJobRank,
} from './model/stage.rules';
export {
  EXPANDED_STAGE_ENCOUNTERS, EXPANSION_GEAR_DROPS, EXPANSION_GEAR_SOURCES,
  FESTIVAL_BALL_CARD_SOURCES, PYRAMID_GEAR_SOURCES, STAGE_ENCOUNTERS,
} from './model/stage-catalog';
export type { FestivalBallCardSource, StageEncounterDetails } from './model/stage-encounters.schema';
export { STANDALONE_WEAPON_DROPS } from './model/standalone-weapon-drops';
export { FESTIVAL_RECOMMENDED_LEVEL } from './model/stage-catalog';

/** 取得依關卡 ID 登錄的選關顯示文字。 */
export { FESTIVAL_BALL_NAME_KEYS, stageTranslationKey } from './model/stage-text';
