import data from './data/difficulty.data.json';
import type { DifficultySliderDefinition, Tier3ModifierDefinition } from './difficulty.schema';
import type { DifficultyPace } from './difficulty.constants';

const { settings } = data;

/** 難度滑桿與 Tier 3 詞條。使用語言 key 呈現介面文字。 */
export const DIFFICULTY_SLIDERS = data.sliders as readonly DifficultySliderDefinition[];
export const TIER3_MODIFIERS = data.modifiers as readonly Tier3ModifierDefinition[];

/** 難度計算與正規化共用的倍率、門檻及預設值。 */
export const DEFAULT_DIFFICULTY = settings.defaults;
export const EASY_DIFFICULTY_PRESET = settings.easyPreset;
export const DIFFICULTY_PACE_OPTIONS = settings.paceOptions as readonly DifficultyPace[];
export const DIFFICULTY_PICK_RANGE = settings.pickRange;
export const MAX_SOLO_REWARD_MULT = settings.maxSoloRewardMult;
export const TIER3_MODIFIER_STEP_BONUS = settings.tier3StepBonus;
export const TIER3_MODIFIER_MIN_STAGE_TIER = settings.tier3MinStageTier;
export const EASY_MODE_REWARD_FACTOR = settings.easyRewardFactor;
export const DIFFICULTY_BANK_CAP = settings.bankCap;

/** 保留所有舊倍率供續玩辨識。新局選項由 HUNT_LEVELS 限制。 */
export const HUNT_PRESETS = data.huntLevels;
export const HUNT_CAPS = data.huntCaps;
