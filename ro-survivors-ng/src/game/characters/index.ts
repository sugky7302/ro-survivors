export { validTalentLoadout, saveTalentLoadout, deleteTalentLoadout, expeditionTalents } from './talent-loadouts';
export {
  type Character, type CharacterDraft, type CharacterJobId, type CharacterLook, type CharacterRecord, type CharacterStats, type CharacterV1, PrimaryStat,
} from './character.types';
export {
  CHARACTER_JOB_REFERENCES, CHARACTER_STORAGE_KEY, DEFAULT_CHARACTER_LOOK, MAX_CHARACTERS, characterJob, createCharacter,
  hasHunterFalcon, isCharacterRosterV1, isCharacterV1, isPlayableJob, migrateStandalonePromotion, moveCharacter, normalizeCharacter, removeCharacter, renameCharacter,
  settleCharacterRun, sortCharacters,
} from './character.rules';
export type { CharacterCreation, CharacterRunResult } from './character.rules';
export type { CharacterJobReference } from './character-jobs.schema';
export {
  BASE_LEVEL_CAP, CURRENT_LEVEL_RULES, JOB_LEVEL_CAP, canAwaken, isAwakened, jobLevelLimit, PRIMARY_STATS, STAT_MAXIMUM, STAT_MINIMUM,
  baseExperienceToNext, canRaiseStat, grantExperience, initialStats, jobExperienceToNext, jobRankOffset,
  remainingStatPoints, rollStartingStats, statBudget, statUpgradeCost,
} from './character-growth.rules';
export type { LevelProgress } from './character-growth.rules';
export { characterNameError } from './character-name.rules';
export { CharacterNameError } from './character-name.rules';
export { activeTiming, CAST_DEX_DIVISOR, castTimeSeconds, hasteFactor } from '../combat/cast-time';
export {
  AREA_CURVE, BASE_CRITICAL_CHANCE, BASE_CRITICAL_MULTIPLIER, CAST_EXAMPLE_SECONDS,
  DIMINISH_PASSIVE_STATS, DIMINISH_SKILL_MODS, LUK_CRITICAL_PER_POINT,
  MAX_CHEST_DISCOUNT, MAX_DAMAGE_REDUCTION, MAX_FLEE_CHANCE,
  OVERLEVEL_EXP_FACTOR, OVERLEVEL_EXP_MIN, POWER_CURVE_COEFFICIENT, POWER_CURVE_DIVISOR,
  POWER_CURVE_PROMOTION, REACH_SPEED_CAP, basicAttackPower, combatPower, diminishCombatBonus,
  estimateIncomingHit, estimatePlayerHit, overlevelExpMultiplier, primaryCombatPreview,
} from './combat-preview';
export {
  AGI_HASTE_PER_POINT,
  BASE_LEVEL_UP_HEAL_PCT,
  RUN_LEVEL_CARD_CHOICES,
  RUN_LEVEL_DAMAGE_PER_LEVEL,
  RUN_LEVEL_HP_PER_LEVEL,
  RUN_SKILL_SLOTS,
} from '../combat/combat.constants';
export {
  BASIC_ATTACK_CAP_MS, OVERFLOW_CRIT_BASE, basicAttackOverflow, overflowCriticalMultiplier, overflowOutcomes, rollOverflow,
} from '../combat/combat-overflow';
// 紙娃娃在啟動時需要角色的武器類型。直接轉匯識別碼可讓卡片與道具目錄維持延遲載入。
export { WeaponType } from '../items/item-identifiers';
export { draftClothRows, resolveDraftLook, generateDraftName } from './creation/draft-appearance';
export * from './advancement';
