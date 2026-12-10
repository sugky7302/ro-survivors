/**
 * 戰鬥模擬核心公開匯出（純 TypeScript，零 Angular / Three.js / DOM 依賴）。
 */

export * from './battle-state';
export * from './battle-constants';
export { DefaultBattleSimulator, createBattleSimulator } from './simulation/battle-simulator';
export {
  BLOOD_SAVAGE_FLOOR,
  applyTowerUpgradesToStats,
  clearEndlessFloor,
  createEndlessRuntime,
  registerEndlessKill,
  resumeEndlessAfterPick,
  toEndlessSummary,
  toPublicEndlessState,
  type MutableEndlessState,
} from './endless-tower';
export { computeBattleStats, addSkillMod, queryTalentExt } from './player/player-init';
export type {
  BattleDerivedPower,
  BattleLoadoutSummary,
  ComputeStatsInput,
  ComputedBattleStats,
} from './player/player-init';
export * from './player/talent-hooks';
export {
  ALL_BUNDLE_TALENT_EXT_KEYS,
  FIN_AUTO_HOOKS,
  FIN_CHAIN_SKILLS,
  FIN_EMPOWER_HOOKS,
  FIN_EXECUTE_HOOKS,
  FIN_FIELD_HOOKS,
  FIN_LEECH_HOOKS,
  FIN_REFRESH_SKILLS,
  STEP_CAST_BUFF_HOOKS,
  TALENT_EFFECT_DETAILS,
} from './talent-effects';
export type {
  FinAutoHookSpec,
  FinEmpowerHookSpec,
  FinExecuteHookSpec,
  FinFieldHookSpec,
  FinLeechHookSpec,
  StepCastBuffHookSpec,
  TalentEffectDetail,
  TalentGearStatDetail,
} from './talent-effects';
export { SKILL_REGISTRY } from '@entities/skill';
export type { SkillRegKind, SkillRegistryEntry } from '@entities/skill';
export {
  EMPTY_BUFF_SNAPSHOT,
  applyHitStatuses,
  computeMonsterDamageToPlayer,
  computePlayerDamageMultiplier,
  computeSkillDamage,
  computeSkillPower,
  createEmptyMonsterStatuses,
  isPlayerLowHp,
  tickMonsterStatuses,
  toPublicMonsterStatuses,
} from './combat/damage-pipeline';
export type {
  ActiveBuffSnapshot,
  ComputePlayerHurtParams,
  ComputeSkillDamageParams,
  DotTickDamage,
  MutableMonsterStatuses,
  PlayerHurtResult,
  SkillDamageResult,
} from './combat/damage-pipeline';
export {
  applySkillUpgrade,
  basicAttackOverflowForStats,
  computeEffectiveSkillMod,
  computeSkillCooldownMs,
  createRuntimeSkillSlot,
  executeActiveSkill,
  getActiveSkillSpec,
  isPassiveSkill,
  rollSkillUpgrade,
  tickSkillSlot,
  toPublicSkillSlot,
} from './skills/skill-executor';
export type { RuntimeSkillSlot, SkillExecutionHost, SkillTargetRef } from './skills/skill-executor';
export { ACTIVE_SKILL_SPECS, PASSIVE_SKILL_SPECS } from '@entities/skill';
export type {
  ActiveSkillArchetype,
  ActiveSkillSpec,
  PassiveSkillSpec,
  SkillEffectParam,
  SkillHitFlags,
} from '@entities/skill';
export {
  MONSTER_CARD_DROPS,
  MONSTER_GEAR_DROPS,
  RUN_ITEM_SPECS,
} from './battle-tables';
export type {
  MonsterGearDropEntry,
  RunItemSpec,
  RunItemStatRatio,
} from './battle-tables';
export {
  createWaveSpawnerState,
  createRuntimeMonster,
  findCurrentWave,
  pickSpawnPoint,
  recomputeMonsterT3Damage,
  resolveStageScript,
  tickWaveSpawner,
  toPublicMonsterState,
  triggerTier3Revenge,
  updateMonstersMovementAndAttacks,
} from './spawning/wave-spawner';
export type { ResolvedStageScript, RuntimeMonster, WaveSpawnerState } from './spawning/wave-spawner';
export {
  rollDroppedGearInstance,
  rollMonsterDeathDrops,
  rollQualityIndex,
  rollT3GearQuality,
  toPublicPickupState,
  updatePickups,
} from './loot/loot-system';
export type { RuntimePickup } from './loot/loot-system';
export {
  canBanishUpgrade,
  canRerollCard,
  autoChestChoice,
  hasAutoChestChoice,
  createFallbackHealChoice,
  createPickerState,
  noBanUpgrade,
  pickerChoiceFlags,
  rollChestChoices,
  rollLevelUpChoices,
} from './progression/picker-system';
export {
  createComboState,
  registerComboKill,
  tickCombo,
  toPublicComboState,
} from './combat/combo-system';
export type { MutableComboState } from './combat/combo-system';
export {
  applyBattleKillsToAchievements,
  buildAchievementRunFromBattle,
  recordMonsterKillToLedger,
} from './spawning/monster-settlement';
export type { KillLedgerSnapshot } from './spawning/monster-settlement';
export { towerHudScoreText, towerSettleShowsScore, towerContinueQueryParams, newRunSettleId } from './tower-display.rules';
export { buildChestSlots } from './progression/chest-slots.rules';
export { DPS_UPDATE_INTERVAL_MS, dpsMemoryValue, dpsToggleNext, shouldAutoPause, shouldUpdateDps } from './battle-page.rules';
