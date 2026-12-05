/**
 * 戰鬥模擬核心公開匯出（純 TypeScript，零 Angular / Three.js / DOM 依賴）。
 */

export * from './battle-state';
export * from './battle-constants';
export { DefaultBattleSimulator, createBattleSimulator } from './battle-simulator';
export { computeBattleStats, addSkillMod } from './player-init';
export type {
  BattleDerivedPower,
  BattleLoadoutSummary,
  ComputeStatsInput,
  ComputedBattleStats,
} from './player-init';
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
} from './damage-pipeline';
export type {
  ActiveBuffSnapshot,
  ComputePlayerHurtParams,
  ComputeSkillDamageParams,
  DotTickDamage,
  MutableMonsterStatuses,
  PlayerHurtResult,
  SkillDamageResult,
} from './damage-pipeline';
export {
  applySkillUpgrade,
  computeEffectiveSkillMod,
  computeSkillCooldownMs,
  createRuntimeSkillSlot,
  executeActiveSkill,
  getActiveSkillSpec,
  isPassiveSkill,
  rollSkillUpgrade,
  tickSkillSlot,
  toPublicSkillSlot,
} from './skill-executor';
export type { RuntimeSkillSlot, SkillExecutionHost, SkillTargetRef } from './skill-executor';
export { ACTIVE_SKILL_SPECS, PASSIVE_SKILL_SPECS } from './data/skill-specs.data';
export type {
  ActiveSkillArchetype,
  ActiveSkillSpec,
  PassiveSkillSpec,
  SkillEffectParam,
  SkillHitFlags,
} from './data/skill-specs.data';
export {
  MONSTER_CARD_DROPS,
  MONSTER_ELEMENTS,
  MONSTER_GEAR_DROPS,
  RUN_ITEM_SPECS,
} from './data/battle-tables.data';
export type {
  MonsterElementInfo,
  MonsterGearDropEntry,
  RunItemSpec,
  RunItemStatRatio,
} from './data/battle-tables.data';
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
} from './wave-spawner';
export type { ResolvedStageScript, RuntimeMonster, WaveSpawnerState } from './wave-spawner';
export {
  rollDroppedGearInstance,
  rollMonsterDeathDrops,
  rollQualityIndex,
  toPublicPickupState,
  updatePickups,
} from './loot-system';
export type { RuntimePickup } from './loot-system';
export {
  createFallbackHealChoice,
  createPickerState,
  rollChestChoices,
  rollLevelUpChoices,
} from './picker-system';
export {
  createComboState,
  registerComboKill,
  tickCombo,
  toPublicComboState,
} from './combo-system';
export type { MutableComboState } from './combo-system';
