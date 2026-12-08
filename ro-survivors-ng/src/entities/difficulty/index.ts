export {
  type BinaryFlag,
  type DifficultyConfig,
  DifficultyPace,
  DifficultySliderKey,
  Tier3ModifierKey,
} from './model/types';
export type { DifficultySliderDefinition, Tier3ModifierDefinition } from './model/difficulty.schema';

export {
  DEFAULT_DIFFICULTY,
  DIFFICULTY_BANK_CAP,
  DIFFICULTY_PACE_OPTIONS,
  DIFFICULTY_PICK_RANGE,
  DIFFICULTY_SLIDERS,
  DIFFICULTY_STORAGE_KEY,
  EASY_DIFFICULTY_PRESET,
  EASY_MODE_REWARD_FACTOR,
  MAX_SOLO_REWARD_MULT,
  TIER3_MODIFIERS,
  TIER3_MODIFIER_MIN_STAGE_TIER,
  TIER3_MODIFIER_STEP_BONUS,
} from './model/difficulty-data';

export {
  applyEasyPreset,
  calculateBaseRewardMult,
  calculateFinalDropMult,
  clearTier3Modifiers,
  countTier3Modifiers,
  encodeTier3ModifierMask,
  getSliderByKey,
  getSliderMax,
  normalizeDifficulty,
  scaleByTier3Modifiers,
} from './model/difficulty.rules';
