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
  listStages,
  normalizeSeenStages,
  stageJobRank,
} from './model/stage.rules';
export { EXPANDED_STAGE_ENCOUNTERS, FESTIVAL_BALL_CARD_SOURCES, PYRAMID_GEAR_SOURCES, STAGE_ENCOUNTERS } from './model/stage-catalog';
export type { FestivalBallCardSource, StageEncounterDetails } from './model/stage-encounters.schema';

/** 取得依關卡 ID 登錄的選關顯示文字。 */
export { FESTIVAL_BALL_NAME_KEYS, stageTranslationKey } from './model/stage-text';
