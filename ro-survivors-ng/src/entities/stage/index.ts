export type {
  SpecialStageDefinition,
  StageBossSpawn,
  StageDefinition,
  StageSecretUnlock,
  StageTier,
  StageUnlockProgressInput,
  StageUnlockStatus,
  StageWaveDefinition,
} from './model/types';

export {
  MVP_SUBSTITUTES,
  SPECIAL_STAGES,
  STAGES,
  STAGES_SEEN_KEY_PREFIX,
} from './model/data/stages.data';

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
} from './model/stage.rules';
export { EXPANDED_STAGE_ENCOUNTERS } from './model/data/expanded-encounters.data';
export { PYRAMID_GEAR_SOURCES } from './model/data/pyramid.data';
export {
  FESTIVAL_BALL_CARD_SOURCES,
  STAGE_ENCOUNTERS,
  type FestivalBallCardSource,
  type StageEncounterDetails,
} from './model/data/stage-encounters.data';

/** 取得依關卡 ID 登錄的選關顯示文字。 */
export { FESTIVAL_BALL_NAME_KEYS, stageTranslationKey } from './model/stage-text';
