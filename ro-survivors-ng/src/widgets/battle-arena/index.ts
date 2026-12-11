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
export { createStageRegistry, stageRegistry, type StageRegistry } from './stages/registry';
export type { StageContext, StageModule, StagePolicies, StagePorts, StageSnapshotHooks } from './stages/stage-module';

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
  cumulativeHitSounds,
  ELEMENT_BOLT_FLIGHT_MS,
  LIGHTNING_STR_START_MS,
  SOUL_STRIKE_FLIGHT_MS,
} from './model/battle-skill-audio';
export { formatCriticalYield, formatDoubleCastYield } from './model/battle-stat-breakdown';
export {
  type BattleAttackTelegraph,
  type BattleBossArea,
  type BattleBossAttackTelegraph,
  type BattleBossDuel,
  type BattleBossTrace,
  type BattleBossTraceArea,
  type BattleBossZone,
  type BattleBuffState,
  type BattleCastVisual,
  type BattleEndlessState,
  type BattleEvent,
  type BattleInitConfig,
  type BattleInput,
  type BattleMonsterState,
  type BattleMoonBell,
  BattlePhase,
  type BattlePickerChoice,
  BattlePickerChoiceKind,
  type BattlePickerState,
  type BattlePickerUpgradeLine,
  BattlePickupKind,
  type BattlePickupState,
  type BattlePlayerState,
  type BattlePlayerStatusState,
  type BattleProjectileState,
  type BattleRunItemSlotEntry,
  BattleRunItemSlotId,
  type BattleSimulator,
  type BattleSkillDamageEntry,
  type BattleSkillModDelta,
  type BattleSkillSlotState,
  type BattleSkillTooltipStats,
  type BattleSkillUpgradeEntry,
  type BattleState,
  type BattleSummary,
  type BattleTestMonsterSpec,
  type BattleZoneState,
  type DamageNumberSeries,
  type MonsterGroundSprite,
  type PickerEffectPreview,
} from './model/battle-state';
export { RUN_ITEM_SPECS } from './model/battle-tables';
export { BossAttackController } from './model/boss-runtime/controller';
export { bossAttackLabelKey } from './model/boss-runtime/label';
export { PYRAMID_BOSS_IMPACT_SPRITE } from './model/boss-runtime/pyramid-attacks';
export { formatAttackSpeedTotal } from './model/combat/attack-speed';
export {
  computeMonsterDamageToPlayer,
  computeSkillDamage,
  createEmptyMonsterStatuses,
  EMPTY_BUFF_SNAPSHOT,
} from './model/combat/damage-pipeline';
export { IncomingDamageLog, incomingDamageSourceKey, type IncomingDamageSummary } from './model/combat/incoming-damage-log';
export { createBattleReplayRng, createMulberry32 } from './model/deterministic-rng';
export { createGearEffectState, type GearEffectState } from './model/gear-effects/gear-effect-state';
export { artisanStrikeHitCount } from './model/gear-effects/gear-effect-runtime';
export { gemIconForValue, rollMonsterDeathDrops } from './model/loot/loot-system';
export { blitzFlight, FALCON_RETURN_MS, type FalconFlightEvent } from './model/player/falcon-timing';
export { computeBattleStats } from './model/player/player-init';
export {
  hasAutoChestChoice,
  passiveUpgradeLines,
  pickerChoiceFlags,
  rollChestChoices,
  rollLevelUpChoices,
} from './model/progression/picker-system';
export { runBattleSteps } from './model/simulation/battle-fixed-step';
export { createBattleSimulator } from './model/simulation/battle-simulator';
export { computeSkillDeityMod, SKILL_DEITY_RULE, skillDeityRankForLevel } from './model/skills/skill-deity';
export {
  applySkillUpgrade,
  createRuntimeSkillSlot,
  getActiveSkillSpec,
  getSkillCountCardsRemaining,
  rollSkillUpgrade,
  toPublicSkillSlot,
} from './model/skills/skill-executor';
export { festivalRitualAreas } from './model/spawning/festival-rare';
export {
  createRuntimeMonster,
  MONSTER_ATTACK_ANIMATION_MS,
  MONSTER_HURT_ANIMATION_MS,
  RANGED_ATTACK_SOUNDS,
  resolveStageScript,
} from './model/spawning/wave-spawner';
export {
  type CastleActor,
  type CastleCamera,
  type CastleSceneFrame,
  type EliteRole,
} from './model/story/castle-elite-fight';
export { type StoryCommand, StoryController, type StoryMap } from './model/story/story-controller';
export {
  LOCK_CELLS,
  STORY_MAPS,
  type StoryId,
  storyPoint,
  SUNKEN_CELLS,
} from './model/story/story-data';
export { withBossHp } from './model/testing/snapshot-fixture';

// 正式頁及尚待搬移的傷害浮字使用的場景入口。
export { monsterStatusVisual } from './lib/actors/battle-monster-visuals';
export { loadBattlePaperdollAppearance } from './lib/actors/battle-player-visuals';
export { BattleSpriteBatches } from './lib/battle-sprite-batches';
export { criticalNumberSymbol, paintCriticalNumberSymbol } from './lib/damage-numbers/critical-number-glyphs';
export { DamageNumberSpritePool } from './lib/damage-numbers/damage-number-sprite-pool';
export { type DamageNumberInk, type DamageNumberSurface, DamageNumberTextures } from './lib/damage-numbers/damage-number-textures';
export { DamageTotalGrid, type DamageTotalPlacement } from './lib/damage-numbers/damage-total-grid';
export { criticalMonsterHitTier, type MonsterHit } from './lib/hit-feedback/battle-hit-feedback';
export { CumulativeHitPitch } from './lib/hit-feedback/cumulative-hit-pitch';
export { hasPlayerImpact } from './lib/hit-feedback/player-hit-feedback';
export { BattleInterpolation, interpolateCastle } from './lib/scene/battle-interpolation';
export { type BattleSceneDamageNumberOptions } from './lib/scene/battle-scene-damage-numbers';
export { BattleScene } from './lib/scene/battle-scene';

export { BattleArenaCanvasComponent } from './ui/battle-arena-canvas.component';
export { type BattleArenaSession, bindBattleSceneTranslator } from './ui/battle-arena-session';
