export type {
  ArenaBounds,
  ArenaConfig,
  ArenaEvent,
  ArenaExpeditionInit,
  ArenaFrame,
  ArenaFrameSource,
  ArenaHandle,
  ArenaInput,
  ArenaOperations,
  ArenaPlayerConfig,
  ArenaSurface,
  ArenaUpdate,
  ExpeditionConfig,
  PracticeConfig,
} from './model/arena.types';
export { createStageRegistry, resolveStageStory, stageRegistry, type StageRegistry } from './stages/registry';
export type { StageMinimapArea, StageModule, StageSnapshotHooks } from './stages/stage-module';

// 正式頁及場景使用的戰場核心入口。
export {
  CRITICAL_HIT_SFX,
  criticalHitSoundUrls,
  GEM_PICKUP_SFX,
  MONSTER_FUSE_SOUNDS,
  resolveBattleBgmTrack,
  stageBgmId,
  ZENY_PICKUP_SFX,
} from './model/battle-audio';
export {
  type BattleClickBounds,
  canBattleClickMove,
  computeBattleClickPath,
  resolveBattleMoveInput,
} from './model/battle-click-move';
export {
  battleChestCost,
  CARD_DROP_RATE_BOSS,
  castTimeSeconds,
  DMG_UPGRADE_BY_RARITY,
  elementalMultiplier,
  QUALITY_EPIC,
  RARITY_UPGRADE_MULTS,
} from './model/battle-constants';
export {
  cumulativeHitSounds, ELEMENT_BOLT_FLIGHT_MS, LIGHTNING_STR_START_MS, SOUL_STRIKE_FLIGHT_MS,
  type BattleAttackTelegraph, type BattleBossArea, type BattleBossAttackTelegraph, type BattleBossDuel,
  type BattleBossTrace, type BattleBossTraceArea, type BattleBossZone, type BattleBuffState,
  type BattleCastVisual, type BattleEndlessState, type BattleEvent, type BattleInitConfig, type BattleInput,
  type BattleMonsterState, type BattleMoonBell, BattlePhase, type BattlePickerChoice, BattlePickerChoiceKind,
  type BattlePickerState, type BattlePickerUpgradeLine, BattlePickupKind, type BattlePickupState,
  type BattlePlayerState, type BattlePlayerStatusState, type BattleProjectileState, type BattleRunItemSlotEntry,
  BattleRunItemSlotId, type BattleSimulator, type BattleSkillDamageEntry, type BattleSkillModDelta,
  type BattleSkillSlotState, type BattleSkillTooltipStats, type BattleSkillUpgradeEntry, type BattleState,
  type BattleSummary, type BattleTestMonsterSpec, type BattleZoneState, type DamageNumberSeries,
  type MonsterGroundSprite, type PickerEffectPreview, BossAttackController, bossAttackLabelKey,
  PYRAMID_BOSS_IMPACT_SPRITE, IncomingDamageLog, incomingDamageSourceKey, type IncomingDamageSummary,
  createGearEffectState, type GearEffectState, artisanStrikeHitCount, gemIconForValue, rollMonsterDeathDrops,
  blitzFlight, FALCON_RETURN_MS, type FalconFlightEvent, hasAutoChestChoice, passiveUpgradeLines,
  pickerChoiceFlags, rollChestChoices, rollLevelUpChoices, runBattleSteps, createBattleSimulator,
  computeSkillDeityMod, SKILL_DEITY_RULE, skillDeityRankForLevel, applySkillUpgrade, createRuntimeSkillSlot,
  getActiveSkillSpec, getSkillCountCardsRemaining, rollSkillUpgrade, toPublicSkillSlot, createRuntimeMonster,
  MONSTER_ATTACK_ANIMATION_MS, MONSTER_HURT_ANIMATION_MS, RANGED_ATTACK_SOUNDS, resolveStageScript, withBossHp,
} from './model/game';
export { formatCriticalYield, formatDoubleCastYield } from './model/battle-stat-breakdown';
export { RUN_ITEM_SPECS } from './model/battle-tables';
export { formatAttackSpeedTotal } from './model/combat/attack-speed';
export {
  computeMonsterDamageToPlayer,
  computeSkillDamage,
  createEmptyMonsterStatuses,
  EMPTY_BUFF_SNAPSHOT,
} from './model/combat/damage-pipeline';
export { createBattleReplayRng, createMulberry32 } from './model/deterministic-rng';
export { computeBattleStats } from './model/player/player-init';
export { festivalRitualAreas } from './lib/battle-visuals';
export type { StoryActorPose, StoryCamera, StoryFrame } from './model/story/story-frame';
export type { StoryCommand, StoryController, StoryMap } from './model/story/story-runtime';
export {
  storyPoint,
} from './model/story/story-data';

// 正式頁及尚待搬移的傷害浮字使用的場景入口。
export { monsterStatusVisual } from './lib/battle-visuals';
export { loadBattlePaperdollAppearance } from './lib/battle-visuals';
export { BattleSpriteBatches } from './lib/battle-sprite-batches';
export { criticalNumberSymbol, paintCriticalNumberSymbol } from './lib/renderer';
export { DamageNumberSpritePool } from './lib/renderer';
export { type DamageNumberInk, type DamageNumberSurface, DamageNumberTextures } from './lib/renderer';
export { DamageTotalGrid, type DamageTotalPlacement } from './lib/renderer';
export { criticalMonsterHitTier, type MonsterHit } from './lib/hit-feedback/battle-hit-feedback';
export { CumulativeHitPitch } from './lib/hit-feedback/cumulative-hit-pitch';
export { hasPlayerImpact } from './lib/renderer';
export { BattleInterpolation, interpolateStoryFrame } from './lib/scene/battle-interpolation';
export type { BattleSceneDamageNumberOptions } from './lib/renderer';
export { BattleScene } from './lib/battle-visuals';

export { type BattleArenaSession, bindBattleSceneTranslator } from '@web/adapters/battle';
export { BattleDamageNumbers, pageDamageNumberOptions } from './lib/battle-visuals';
export { type ProjectedDamageNumber, damageNumberColor, criticalNumberStyle, criticalNumberPose, type DamageNumberPose } from './lib/renderer';
export {
  battleRewards, prepareExpedition, resolveExpeditionStart, shouldConsumeSnapshot, canSaveBattle, RunMode,
} from './model/game';
