export type { BinaryFlag, DifficultyConfig } from './difficulty.types';
export {
  DIFFICULTY_STORAGE_KEY, DifficultyPace, DifficultySliderKey, Tier3ModifierKey,
} from './difficulty.constants';
export type { DifficultySliderDefinition, Tier3ModifierDefinition } from './difficulty.schema';

export {
  DEFAULT_DIFFICULTY,
  DIFFICULTY_BANK_CAP,
  DIFFICULTY_PACE_OPTIONS,
  DIFFICULTY_PICK_RANGE,
  DIFFICULTY_SLIDERS,
  EASY_DIFFICULTY_PRESET,
  EASY_MODE_REWARD_FACTOR,
  MAX_SOLO_REWARD_MULT,
  TIER3_MODIFIERS,
  TIER3_MODIFIER_MIN_STAGE_TIER,
  TIER3_MODIFIER_STEP_BONUS,
} from './difficulty.catalog';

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
} from './difficulty.rules';
export { HuntLevel } from './difficulty.constants';
export * from './hunt-rewards';
