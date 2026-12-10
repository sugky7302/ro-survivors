import { IncomingDamageLog } from './incoming-damage-log';
import { inSkillCone } from './skill-cone-targets';
import { skillAtomSnapshotSchema } from './skill-atom-snapshot';
import { getSkillProgram, LATEST_SKILL_ATOMS_RULES } from '@entities/skill';
import { thunderstormImpactSound } from './battle-skill-audio';
import { runSkillAtomTask } from './skill-atom-executor';
import type { AtomDamageSource, SkillAtomImpactHost, SkillAtomTask, SkillProjectileSpawn } from './skill-atom-types';
import { hasHunterFalcon } from '@entities/character';
import type { FalconTiming } from './falcon-timing';
/**
 * 戰鬥模擬器主實作（純 TypeScript，零 Angular / Three.js / DOM 依賴）。
 * 整合屬性合成、傷害管線、全 199 技能、波次／精英／獸潮／頭目／Tier 3、碰撞、掉落、
 * 升級／寶箱選卡、連擊、勝負結算與 RunSnapshotV1 快照還原。
 */

import { isGearInstance, type GearInstance } from '@entities/account-stash';
import { getCardById } from '@entities/card';
import { getEquipmentById, readForgeState, RarityIndex } from '@entities/item';
import { getSkill, isSecondJobSkill, MAGE_DEITY, SECOND_JOB_SKILLS, SkillTag } from '@entities/skill';
import type { CheatCommand } from '@features/cheat-commands';
import type { PerkId } from '@entities/achievement';
import { AGI_HASTE_PER_POINT, JOB_LEVEL_CAP, OVERFLOW_CRIT_BASE, grantExperience, hasteFactor, jobExperienceToNext, jobRankOffset, type LevelProgress } from '@entities/character';
import { normalizeDifficulty, type DifficultyConfig, type DifficultyPace } from '@entities/difficulty';
import { getJob } from '@entities/job';
import {
  MONSTER_DIE_SOUNDS,
  bossTreeDefinition,
  canMonsterSprout,
  evaluateMonsterFlee,
  evaluateMonsterFuse,
  evaluateMonsterHatch,
  getMonster,
  getMonsterAttributes,
  getOriginalMonsterAttributes,
  shouldCountMonsterKill,
  MonsterElement,
  MonsterTier,
} from '@entities/monster';
import { PET_CATALOG, PetSignatureKind } from '@entities/pet';
import { EXPANDED_RUN_ITEM_SPECS, runItemStatBonus } from '@entities/run-item';
import { stageJobRank } from '@entities/stage';
import {
  captureRunSnapshot,
  festivalBallsFromSnapshot,
  restoreRunSnapshot,
  type IncomingDamageSource,
  type RunCheatState,
  type RunItemSnapshot,
  type RunPlayerStatusSnapshot,
  type RunSnapshotV1,
} from '@entities/run-session';
import {
  EXPANDED_STATUS_IDS,
  HARD_CC_IMMUNITY_SEC,
  applyDamageToActiveStatuses,
  computeStatusStatModifiers,
  deriveMonsterStatusStats,
  evaluateStatusApplication,
  getExpandedStatus,
  getMonsterStatusAttack,
  isHardCcStatus,
  tickActiveStatus,
  type ActiveStatusInstance,
  type AggregatedStatusModifiers,
  type ExpandedStatusId,
} from '@entities/status-effect';
import { TOWER_RULES, readTowerProgress, TowerKillKind } from '@entities/tower';
import {
  applyTowerUpgradesToStats,
  clearEndlessFloor,
  createEndlessRuntime,
  registerEndlessKill,
  resumeEndlessAfterPick,
  toEndlessSummary,
  toPublicEndlessState,
  type MutableEndlessState,
} from './endless-tower';
import {
  SKILL_DEITY_RULE,
  computeSkillDeityMod,
  skillDeityRankForLevel,
} from './skill-deity';

import { bounceThrowStone, hitDeityArea } from './skill-deity-effects';
import type { DeityDash, SkillGroundCast, SkillHitContext, Vending, SkillPoint } from './skill-execution-host';
import { loadPickerHand, migrateUpgradeEntry, readPerkCount, savePickerHand } from './run-picker-snapshot';
import {
  capturePyramidMonster, capturePyramidPlayer, nonNegativeNumber, restorePyramidMonster,
  restorePyramidPlayer, restoreOverflowWeapon, snapshotRecord, type RuntimeBuff,
} from './pyramid-snapshot';
import {
  FESTIVAL_RARE_BOSS, FESTIVAL_RITUAL_MS, festivalRareAtStart, restoreFestivalRare, startFestivalRitual,
} from './festival-rare';
import { connectedWalkablePoints, nearestWalkablePoint, sweepGroundMotion } from './nearest-walkable';
import { MonsterChaseNavigation } from './monster-chase-navigation';
import { GEM_PICKUP_SFX, MONSTER_FUSE_SOUNDS, ZENY_PICKUP_SFX } from './battle-audio';
import { battlePetView, createBattlePet, updateBattlePet, type RuntimeBattlePet } from './battle-pet';
import { compareTargetPriority, pickRandomTargets } from './target-priority';
import { createBattleReplayRng, createMulberry32, towerFloorCardSeed, type BattleRandom } from './deterministic-rng';
import { bossDirectorSnapshotSchema } from './boss-attacks/boss-tree-snapshot';
import { BossAttackController } from './boss-attacks/controller';
import { THRONE_FINAL_AT_MS } from './boss-attacks/goblin-throne';
import {
  PET_SPEECH,
  PET_SPEECH_SOUNDS,
  createPetSpeechState,
  petSpeechDeath,
  petSpeechGreeting,
  petSpeechHurt,
  petSpeechKill,
  type PetSpeechEvent,
  type PetSpeechState,
} from './pet-speech';
import { STORY_BOSS_HP } from './story/story-data';
import {
  BLEED_HEAL_CAP_PER_SEC_PCT,
  DEATH_TRANSITION_SEC,
  DEFAULT_MAP_BOUNDS,
  JOB_CAP_DECAY_BASE,
  JOB_EXP_RATIO,
  LUK_CRIT_PER_POINT,
  BASE_CRIT_MULT,
  LUK_DOUBLE_PER_POINT,
  LUK_FLEE_PER_POINT,
  MAX_STEP_SEC,
  MOVE_SPEED_SCALE,
  MVP_TIMED_WINDOW_SEC,
  PICKER_SHIELD_SEC,
  PLAYER_COLLISION_RADIUS,
  REGEN5_INTERVAL_SEC,
  REVIVE_KNOCKBACK_FORCE,
  REVIVE_KNOCKBACK_RADIUS,
  STILL_THRESHOLD_SEC,
  T3_BOSS_UP,
  VICTORY_LOOT_GRACE_SEC,
  battleChestCost,
  comboDamageMultiplier,
  expRequiredForLevel,
  levelDiffExpPenalty,
  maxSkillSlotsForRank,
  createEmptySkillMod,
  ZERO_DAMAGE_SKILL_IDS,
} from './battle-constants';
import {
  BattlePhase,
  BattlePickerChoiceKind,
  BattlePickupKind,
  type BattleBuffState,
  type BattleEvent,
  type DamageNumberSeries,
  type BattleInitConfig,
  type BattleMonsterState,
  type BattleInput,
  type BattleLootLedger,
  type BattleMapBounds,
  type BattlePickerChoice,
  type BattlePickerState,
  type BattlePlayerState,
  type BattlePlayerStatusState,
  type BattleProjectileState,
  type BattleRunItemSlotEntry,
  type BattleRunItemSlotId,
  type BattleSimulator,
  type BattleSkillDamageEntry,
  type BattleSkillUpgradeEntry,
  type BattlePlayerStats,
  type BattleStatBreakdownRow,
  type PickerEffectPreview,
  type BattleState,
  type BattleSummary,
  type BattleTestMonsterSpec,
  type BattleZoneState,
} from './battle-state';
import {
  type MutableComboState,
  createComboState,
  registerComboKill,
  tickCombo,
  toPublicComboState,
} from './combo-system';
import {
  type ActiveBuffSnapshot,
  EMPTY_BUFF_SNAPSHOT,
  accumulatePoison,
  applyHitStatuses,
  computeMonsterDamageToPlayer,
  computeSkillDamage,
  isPlayerLowHp,
  tickMonsterStatuses,
} from './damage-pipeline';
import {
  createTalentHookRuntimeState,
  evaluateDamageMultHooks,
  getBurnRampMultiplier,
  runCastHooks,
  runHitHooks,
  runHurtHooks,
  resolveAutoGuardBlock,
  resolveKaupeCounter,
  runKillHooks,
  runStartHooks,
  runTickHooks,
  type HitHookTarget,
  type TalentHookActionHost,
  type TalentHookRuntimeState,
} from './talent-hooks';
import { RUN_ITEM_SPECS } from './battle-tables';
import {
  BASIC_ATTACK_CAST_SOUNDS, battleSkillHitSound, COLD_BOLT_ICE_HIT_SFX, cumulativeHitSounds,
  HINDSIGHT_BOLT_AUDIO, SIGHT_PULSE_SFX, skillCastVolume, skillHitVolume,
} from './battle-skill-audio';
import { ACTIVE_SKILL_SPECS, PASSIVE_SKILL_SPECS, type SkillHitFlags } from '@entities/skill';
import {
  type RuntimePickup,
  rollDroppedGearInstance,
  rollMonsterDeathDrops,
  gemIconForValue,
  isGemIcon,
  toPublicPickupState,
  updatePickups,
} from './loot-system';
import {
  autoChestChoice,
  canBanishUpgrade,
  canRerollCard,
  chestChoiceKey,
  chestRerollOverlap,
  rollChestSlotChoice,
  CHEST_REROLL_ATTEMPTS,
  createPickerState,
  passiveUpgradeLines,
  rollChestChoices,
  rollLevelUpChoices,
} from './picker-system';
import { passiveBonuses, rollPassiveBonuses, type PassiveBonuses, type PassiveProgress } from './passive-upgrade';
import {
  type BattleDerivedPower,
  type BattleLoadoutSummary,
  type ComputedBattleStats,
  addSkillMod,
  computeBattleStats,
  queryTalentExt,
} from './player-init';
import { buildBattleStatBreakdown, computeStatStages } from './battle-stat-breakdown';
import {
  type RuntimeSkillSlot,
  type SkillExecutionHost,
  type SkillTargetRef,
  applySkillUpgrade,
  basicAttackOverflowForStats,
  getActiveSkillSpec,
  computeEffectiveSkillMod,
  counterPlayerHit,
  createRuntimeSkillSlot,
  executeActiveSkill,
  isPassiveSkill,
  sharedSkillUpgrades,
  skillTooltipStats,
  tickSkillSlot,
  toPublicSkillSlot,
} from './skill-executor';
import { buildAttackSpeedRow, attacksPerSecondFromIntervalMs, type AttackSpeedRow } from './attack-speed';
import {
  isTideElite,
  isShamanCaster,
  MONSTER_HURT_ANIMATION_MS,
  type RuntimeMonster,
  type WaveSpawnerState,
  createRuntimeMonster,
  createWaveSpawnerState,
  T3_CASTER_INTERVAL_SEC,
  enrageSiblingGroupBosses,
  findCurrentWave,
  pickSpawnPoint,
  resolveStageScript,
  tickWaveSpawner,
  toPublicMonsterState,
  triggerTier3Revenge,
  recomputeMonsterT3Damage,
  updateMonstersMovementAndAttacks,
} from './wave-spawner';

interface ProjectileCarry {
  readonly kind: 'drag' | 'vortex';
  readonly multiplier: number;
  readonly targets: Map<RuntimeMonster, { x: number; y: number }>;
}

/** 模擬中的投射物。發射時保存來源與音效，讓遠程攻擊可在來源死亡後結算。 */
interface RuntimeProjectile {
  readonly skillAtom?: true;
  /** 延遲命中保留發動時的來源與倍率。 */
  readonly hitContext?: SkillHitContext;
  readonly id: number;
  readonly skillId: string;
  readonly isBasic: boolean;
  readonly owner: 'player' | 'monster';
  readonly attackerId?: number;
  readonly hitSound?: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  readonly radius: number;
  pierceLeft: number;
  ttlMs: number;
  readonly maxTtlMs: number;
  readonly rawDamage: number;
  readonly element: string;
  readonly fx: string;
  readonly hitFlags?: SkillHitFlags;
  readonly returning?: boolean;
  readonly hitIds: Set<number>;
  readonly carry?: ProjectileCarry;
  shakeOnShieldEnd?: boolean;
}

/** 怪物一般攻擊沿用既有音量，每種音效最多同時播放三個聲部。 */
const MONSTER_ATTACK_SFX_OPTIONS = { volume: 0.3, limit: 3 } as const;

/** 記錄地面與召喚效果的脈衝時間，以及陷阱剩餘觸發次數。 */
interface RuntimeZone {
  /** 延遲命中保留發動時的來源與倍率。 */
  readonly hitContext?: SkillHitContext;
  readonly id: number;
  readonly skillId: string;
  readonly owner: 'player' | 'monster';
  readonly kind: BattleZoneState['kind'];
  x: number;
  y: number;
  readonly radius: number;
  ttlMs: number;
  readonly maxTtlMs: number;
  readonly tickMs: number;
  tickAccMs: number;
  readonly pulseThroughExpiry?: boolean;
  readonly nearestTargetDelayMs?: number;
  trapTriggers?: number;
  readonly rawDamagePerTick: number;
  readonly healPerTick?: number;
  readonly element: string;
  readonly fx: string;
  readonly hitFlags?: SkillHitFlags;
  orbitAngle?: number;
  readonly orbitRadius?: number;
  readonly orbitSpeed?: number;
  readonly wallSpin?: { readonly x: number; readonly y: number; readonly speed: number };
  readonly sightPulse?: { readonly radius: number; readonly damage: number };
  nextSightPulseMs?: number;
}

interface ActiveBastion {
  remaining: number;
  absorbed: number;
  expiresMs: number;
}

const VENDING_LANDING_MS = 260;

interface ActiveVending {
  readonly id: number;
  readonly startedMs: number;
  readonly skill: Vending;
  readonly activeMs: number;
  readonly expiresMs: number;
  readonly targets: Set<number>;
  refreshTargetsMs: number;
  nextBossShotMs: number;
  nextMeleeShotMs: number;
}

interface MutableDamageEntry {
  readonly skillId: string;
  totalDamage: number;
  hits: number;
  kills: number;
  maxHit: number;
  sinceSec: number;
  readonly byPart: Record<string, number>;
}

/** 舊閉包與新原子共用排程，以保留同一步的插入次序。 */
type ScheduledAction = { delayMs: number } & (
  { readonly fn: () => void } | { readonly atom: SkillAtomTask }
);

/** 原作 soul_linker：在技能效果發生時觸發，包含延遲命中與神祇效果。 */
const SKILL_EFFECT_SHAKES: Readonly<Record<string, readonly [durationMs: number, magnitude: number] | undefined>> = {
  fx_magnum: [300, 6],
  fx_bash_slam: [300, 5],
  fx_lord_of_vermilion: [300, 5],
  fx_sharp_shooting: [80, 2],
  fx_retreat_shot: [80, 2],
  fx_holy_smite: [150, 4],
  fx_cart_revolution: [140, 4],
  fx_stampede: [160, 5],
  fx_combo_finish: [150, 4],
  fx_asura_strike: [300, 8],
  fx_rush_quake: [250, 6],
};

/** 預設純 TypeScript 戰鬥模擬器實作 */
const RUN_PICKUP_KINDS = new Set(['gem', 'meat', 'zeny', 'chest', 'gear', 'card', 'egg', 'jewel', 'ball', 'shrine', 'magnet']);

/** 戰鬥中按槽位保存的道具及其每次取得的數值。 */
type RuntimeRunItemSlots = Map<BattleRunItemSlotId, { item: string; vals: number[]; quality: number }>;

/** 管理純 TypeScript 戰鬥模擬的執行期狀態與續玩快照。 */
export class DefaultBattleSimulator implements BattleSimulator {
  private config!: BattleInitConfig;
  private rng: BattleRandom = createMulberry32(0);
  private seed = 0;
  private petRng: () => number = Math.random;
  private petSpeech: PetSpeechState = createPetSpeechState();
  private autoSelectSkills = false;
  private autoSelectChests = false;
  private difficulty!: DifficultyConfig;
  private mapBounds: BattleMapBounds = DEFAULT_MAP_BOUNDS;
  private monsterNavigation?: MonsterChaseNavigation;
  private waveState!: WaveSpawnerState;

  private phase: BattlePhase = 'running';
  private elapsedMs = 0;
  private deathTimerMs = 0;
  private victoryGraceMs: number | null = null;
  private lootUntilMs: number | null = null;
  private invulnMs = 0;
  private hitFlashMs = 0;
  private attackAnimMs = 0;
  private castAnimMs = 0;
  private castElement: string | undefined;

  // 玩家位置與移動
  private playerX: number = DEFAULT_MAP_BOUNDS.spawnX;
  private playerY: number = DEFAULT_MAP_BOUNDS.spawnY;
  private playerVx = 0;
  private playerVy = 0;
  private facingX = 1;
  private facingY = 0;
  private aimX = 1;
  private aimY = 0;
  private moving = false;
  private stillTimeSec = 0;
  private dead = false;

  // 玩家生命、護盾、等級與經驗
  private hp = 100;
  private shield = 0;
  private level = 1;
  private exp = 0;
  private expNext = expRequiredForLevel(1);
  private pendingLevelUps = 0;
  private bankedLevels = 0;
  private bankedChestCosts: number[] = [];
  private revivesUsed = 0;

  // 再生與流血吸血計時
  private regen5TimerSec = REGEN5_INTERVAL_SEC;
  private bleedHealResetSec = 0;
  private bleedHealLeft = 0;
  private lastMeatAtSec = 0;

  // 角色局外累計經驗（對齊 Iw charExp）
  private charBaseExpGained = 0;
  private charJobExpGained = 0;
  private charTrackBaseLevel = 1;
  private charJobProgress: LevelProgress = { level: 1, exp: 0 };
  private charJobLimit: number = JOB_LEVEL_CAP[1];
  private charJobStageCap = Infinity;

  // 屬性、衍生威力、配置
  private stats!: BattlePlayerState['stats'];
  private derived!: BattleDerivedPower;
  private loadout!: BattleLoadoutSummary;
  private playerBaseSpeed = 140;
  private hookState: TalentHookRuntimeState = createTalentHookRuntimeState();
  private readonly bossAttacks = new BossAttackController();
  /** 本局不重複掉落寵物蛋之寵物 ID 集合（對齊 `main-B5fPZH1M.js` `@539257` `this.noEgg = new Set(U_())`）。 */
  private noEgg = new Set<string>();

  // 技能、被動、局內道具、臨時增益
  private skills: RuntimeSkillSlot[] = [];
  private skillSlots: string[] = [];
  private passives: Record<string, PassiveProgress> = {};
  private passiveRanks: Record<string, number> = {};
  /** 原作 `kp.slots`：每格最多一件道具。 */
  private runItemSlots: RuntimeRunItemSlots = new Map();
  private buffs: RuntimeBuff[] = [];
  /** 擴充模式：玩家進行中的異常狀態（非擴充模式始終為空）。 */
  private playerStatuses: {
    id: ExpandedStatusId;
    remainingSec: number;
    durationSec: number;
    tickAccSec: number;
    stacks: number;
  }[] = [];
  /** 擴充模式：硬控結束或受擊解除後的同狀態免疫倒數（ms）。 */
  private playerStatusImmunityMs: Partial<Record<ExpandedStatusId, number>> = {};
  /** 擴充模式（E4）：本局天地樹果釀是否已觸發（每局一次）。 */
  private yggdrasilBrewUsed = false;

  // 選卡與成就 perk 剩餘次數
  private perksLeft: Record<PerkId, number> = {
    reroll: 0,
    reroll_card: 0,
    banish: 0,
    banish_up: 0,
    focus: 0,
  };
  private banishedIds = new Set<string>();
  private focusedIds = new Set<string>();
  private pendingPicker: BattlePickerState | null = null;
  private pendingChestCost = 0;
  private skillDeityPending = false;

  // 實體清單與遞增 ID
  private nextEntityId = 1;
  private readonly monsters: RuntimeMonster[] = [];
  private readonly monstersById = new Map<number, RuntimeMonster>();
  private projectiles: RuntimeProjectile[] = [];
  private zones: RuntimeZone[] = [];
  private pickups: RuntimePickup[] = [];
  private scheduled: ScheduledAction[] = [];
  private readonly dueActions: ScheduledAction[] = [];
  private readonly atomAreaTargets: RuntimeMonster[][] = [[]];
  private atomAreaDepth = 0;
  private readonly atomHost: SkillAtomImpactHost = {
    rng: () => this.rng(),
    spawnProjectile: (projectile) => this.spawnSkillProjectile(projectile),
    showHitFeedback: (task) => this.presentMonsterHit(this.monstersById.get(task.targetId), task.event, task.hurtSound),
    findEnemyById: (id) => this.findSkillEnemyById(id),
    trackedEnemy: (id) => {
      const monster = this.monstersById.get(id);
      return monster && this.toSkillTargetRef(monster);
    },
    findEnemiesInRadius: (x, y, radius) => this.findEnemiesInRadius(x, y, radius),
    dealDirectDamage: (params) => this.dealSkillDamage(params),
    emitFx: (x, y, radius, fx, durationMs, target) => this.emitSkillFx(x, y, radius, fx, durationMs, target),
    emitSfx: (sound, volume, limit) => this.events.push({ type: 'sfx', sound, volume,
      ...(limit !== undefined && { limit }) }),
    reserve: (id, amount) => {
      const monster = this.monstersById.get(id);
      if (!monster || monster.dead) return false;
      this.incomingBoltDamage.set(monster, (this.incomingBoltDamage.get(monster) ?? 0) + amount);
      return true;
    },
    release: (id, amount) => {
      const monster = this.monstersById.get(id);
      if (monster) this.releaseBoltDamage(monster, amount);
    },
    schedule: (delayMs, atom) => this.scheduled.push({ delayMs, atom }),
    damageArea: (source, x, y, radius, options) => this.damageSkillAtomArea(source, x, y, radius, options),
  };
  private readonly provokedUntil = new Map<number, number>();
  private ruwachHealUntil = 0;
  private ruwachHealCount = 0;
  private bastion: ActiveBastion | null = null;
  private yggdrasil: (SkillPoint & { readonly expiresMs: number }) | null = null;
  private deityDash: { readonly effect: DeityDash; ageMs: number } | null = null;
  private vending: ActiveVending | null = null;
  private vendingMachines: ActiveVending[] = [];

  // 連擊、擊殺與戰利品
  private combo: MutableComboState = createComboState();
  private kills = 0;
  private bossKills = 0;
  private killsByMonster: Record<string, number> = {};
  private readonly incomingDamage = new IncomingDamageLog();
  private damageLogMap = new Map<string, MutableDamageEntry>();

  private zeny = 0;
  private battlePet?: RuntimeBattlePet;
  private kafra = 0;
  private chestsOpened = 0;
  private nextChestMessageAtMs = 0;
  private lootGear: GearInstance[] = [];
  private lootCards: number[] = [];
  private lootEggs: number[] = [];
  private lootJewels: string[] = [];
  private lootBalls: number[] = [];
  private mvpsDefeated: string[] = [];

  private events: BattleEvent[] = [];
  /** 同一個模擬步中的冰箭術命中共用一層冰聲。 */
  private coldBoltIceHitEmitted = false;
  private lastIceBurstShakeMs = -Infinity;
  private summary: BattleSummary | null = null;
  private endless: MutableEndlessState | null = null;
  private expandedContent = false;
  private secondJobSkillRules = false;
  /** 本局規則於開局或讀取存檔時決定。 */
  private overflowRules = true;
  /** 新局一般生成從整關怪物聯集抽（原作 mixPool）；舊續玩與舊重播缺少旗標時沿用逐波怪物池。 */
  private stageMixPoolRules = true;
  /** 新局套用原作怪物縮放；舊續玩與舊重播缺少旗標時沿用滿值傷害。 */
  private monsterScalingRules = true;
  /** 新局：投射物目標數＝同時瞄準的不同敵人數（原作 `Gt.fire`）。 */
  private projectileTargetsRules = true;
  private multiTargetRules = true;
  private bossTreeRules: false | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 = false;
  private skillAtomsRules: false | 1 | 2 | 3 | 4 = LATEST_SKILL_ATOMS_RULES;
  private stageRampRules = true;
  /** 是否執行神祇的戰鬥效果（極寒、連鎖閃電、靈魂充能）；舊續玩與舊重播為 false。 */
  private deityCombatRules = true;
  /** 聖靈召喚神祇累積的靈魂充能層數，下次施放時轉為追加目標並清空。 */
  private soulCharge = 0;
  private soulChargeAppliedAtMs = 0;
  /** 是否套用「首領不是必掉裝備」的機率上限；舊續玩與舊重播為 false。 */
  private bossLootRules = true;
  /** 依新局、快照或重播版本決定一般裝備池。 */
  private affixPoolRules: 1 | 2 | undefined = 2;
  /** 新局使用有效等級詞綴，舊局依存檔版本決定。 */
  private skillLevelAffixRules = true;
  /** 新局一般掉落使用 T1～T7 詞綴階級；舊續玩與舊重播為 false。 */
  private affixTierRules = true;
  /** 新局的入場裝備供續玩及重播重用。 */
  private affixLoadout?: NonNullable<RunSnapshotV1['affixLoadout']>;
  /** 是否讓原作 0 傷害技能不套用 14 點退回傷害；舊續玩與舊重播為 false。 */
  private zeroDamageSkillRules = true;
  private deadTargetMultiHitRules = true;
  private readonly incomingBoltDamage = new WeakMap<RuntimeMonster, number>();
  /** 開局時鎖定新制裝備及其詞條和孔位。 */
  private forgeLoadout?: NonNullable<RunSnapshotV1['forgeLoadout']>;
  private storyActor?: BattleMonsterState;
  private cheat?: RunCheatState;

  /** 初始化一局獨立戰鬥，重設前一局的選取設定。 */
  init(config: BattleInitConfig): BattleState {
    const version = config.affixPoolRules;
    this.affixPoolRules = version === false ? undefined : version === 1 || version === true ? 1 : 2;
    this.skillLevelAffixRules = this.affixPoolRules !== undefined && config.skillLevelAffixRules !== false;
    // 只有帶旗標的新局使用詞綴階級；舊續玩與舊重播不帶此旗標。
    this.affixTierRules = this.affixPoolRules !== undefined && config.affixTierRules !== false;
    const locked = this.affixPoolRules ? config.affixLoadout : undefined;
    const lockedGear = locked?.gear.filter(isGearInstance);
    if (locked && lockedGear && lockedGear.length === locked.gear.length) {
      config = {
        ...config,
        character: { ...config.character, equipped: locked.equipped, runeWordChoice: locked.runeWordChoice },
        stash: { ...config.stash, inventory: lockedGear },
      };
    }
    const equipped = config.character.equipped;
    const equipmentIds = new Set(Object.values(equipped));
    const gear = config.stash.inventory.filter(({ uid }) => equipmentIds.has(uid));
    const found = new Set(gear.map(({ uid }) => uid));
    this.affixLoadout = this.affixPoolRules ? structuredClone({
      equipped: Object.fromEntries(Object.entries(equipped).filter(([, uid]) => found.has(uid))),
      gear,
      runeWordChoice: config.character.runeWordChoice,
    }) : undefined;
    this.forgeLoadout = config.forgeSkillRules !== false && gear.some((entry) => readForgeState(entry))
      ? structuredClone({ equipped, gear, runeWordChoice: config.character.runeWordChoice,
        ...(!config.legacyStarTide && { relicRuneRules: 1 as const }) }) : undefined;
    this.config = this.forgeLoadout ? {
      ...config,
      character: { ...config.character, equipped: this.forgeLoadout.equipped, runeWordChoice: this.forgeLoadout.runeWordChoice },
      stash: { ...config.stash, inventory: gear.map((entry) => structuredClone(entry)) },
    } : config;
    this.cheat = undefined;
    this.overflowRules = config.overflowRules !== false;
    this.stageMixPoolRules = config.stageMixPoolRules !== false;
    this.monsterScalingRules = config.monsterScalingRules !== false;
    this.projectileTargetsRules = config.projectileTargetsRules !== false;
    this.multiTargetRules = config.multiTargetRules !== false;
    this.skillAtomsRules = config.skillAtomsRules === undefined || config.skillAtomsRules === true
      ? LATEST_SKILL_ATOMS_RULES : config.skillAtomsRules;
    this.stageRampRules = config.stageRampRules !== false;
    this.deityCombatRules = config.deityCombatRules !== false;
    this.soulCharge = 0;
    this.soulChargeAppliedAtMs = 0;
    this.bossLootRules = config.bossLootRules !== false;
    this.zeroDamageSkillRules = config.zeroDamageSkillRules !== false;
    this.deadTargetMultiHitRules = config.deadTargetMultiHitRules !== false;
    this.expandedContent = Boolean(config.expandedContent);
    this.seed = config.seed ?? 0;
    this.rng = config.rng ?? createMulberry32(this.seed);
    this.bossTreeRules = config.stageId !== 'endless' && config.bossTreeRules !== false && (config.bossTreeRules === 1 || config.bossTreeRules === 2 || config.bossTreeRules === 3 || config.bossTreeRules === 4 || config.bossTreeRules === 5 || config.bossTreeRules === 6 || config.bossTreeRules === 7 || config.bossTreeRules === 8 || config.bossTreeRules === 9 || config.bossTreeRules === 10 || config.bossTreeRules === 11 ? config.bossTreeRules : 12);
    this.bossAttacks.reset(this.seed, this.bossTreeRules);
    // 寵物發言用獨立 RNG（原作 JH.say 用 oa()，不消耗戰鬥 RNG）。
    this.petRng = createMulberry32((this.seed ^ 0x6d2b79f5) >>> 0);
    this.petSpeech = createPetSpeechState();
    this.difficulty = normalizeDifficulty({ ...config.difficulty });

    // 模擬器自行解析腳本時也要帶入版本旗標，否則舊續玩與舊重播會拿到 mixPool。
    const script = resolveStageScript(config.stageId, this.expandedContent, this.stageMixPoolRules, this.monsterScalingRules,
      this.stageRampRules);
    this.secondJobSkillRules = config.secondJobSkillRules !== false && this.expandedContent &&
      !config.isStory && config.stageId !== 'endless' && !script.isArena;
    this.waveState = createWaveSpawnerState(script, this.difficulty);
    if (script.stageId === 'louyang' && !config.isStory) {
      this.waveState.festivalRare = festivalRareAtStart(this.seed, config.useIncense === true);
    }
    this.mapBounds = config.mapBounds ?? DEFAULT_MAP_BOUNDS;
    this.monsterNavigation = this.mapBounds.isWalkable ? new MonsterChaseNavigation(this.mapBounds) : undefined;

    this.phase = 'running';
    this.elapsedMs = 0;
    this.lastIceBurstShakeMs = -Infinity;
    this.deathTimerMs = 0;
    this.victoryGraceMs = null;
    this.lootUntilMs = null;
    this.invulnMs = 0;
    this.hitFlashMs = 0;
    this.attackAnimMs = 0;
    this.castAnimMs = 0;
    this.castElement = undefined;

    this.playerX = this.mapBounds.spawnX;
    this.playerY = this.mapBounds.spawnY;
    this.battlePet = createBattlePet(config.character.pet, config.pets, this.playerX, this.playerY, this.mapBounds);
    this.playerVx = 0;
    this.playerVy = 0;
    this.facingX = 1;
    this.facingY = 0;
    this.aimX = 1;
    this.aimY = 0;
    this.moving = false;
    this.stillTimeSec = 0;
    this.dead = false;

    this.level = 1;
    this.exp = 0;
    this.expNext = expRequiredForLevel(1, this.config.earlyExpRules);
    this.pendingLevelUps = 0;
    this.bankedLevels = 0;
    this.bankedChestCosts = [];
    this.revivesUsed = 0;
    this.shield = 0;

    this.regen5TimerSec = REGEN5_INTERVAL_SEC;
    this.bleedHealResetSec = 0;
    this.bleedHealLeft = 0;
    this.lastMeatAtSec = 0;

    this.charBaseExpGained = 0;
    this.charJobExpGained = 0;
    this.charTrackBaseLevel = config.character.level;
    this.charJobProgress = { level: config.character.jobLevel, exp: config.character.jobExp };

    this.skills = [];
    this.skillSlots = [];
    this.passives = {};
    this.passiveRanks = {};
    this.runItemSlots.clear();
    this.buffs = [];
    this.playerStatuses = [];
    this.playerStatusImmunityMs = {};
    this.yggdrasilBrewUsed = false;

    this.banishedIds.clear();
    this.focusedIds.clear();
    this.pendingPicker = null;
    this.autoSelectSkills = false;
    this.autoSelectChests = false;
    this.pendingChestCost = 0;
    this.skillDeityPending = false;

    this.nextEntityId = 1;
    this.monsters.length = 0;
    this.monstersById.clear();
    this.storyActor = undefined;
    this.projectiles = [];
    this.zones = [];
    this.pickups = [];
    this.scheduled = [];
    this.provokedUntil.clear();
    this.bastion = null;
    this.yggdrasil = null;
    this.deityDash = null;
    this.vending = null;
    this.vendingMachines = [];
    this.ruwachHealUntil = 0;
    this.ruwachHealCount = 0;

    this.combo = createComboState();
    this.kills = 0;
    this.bossKills = 0;
    this.killsByMonster = {};
    this.damageLogMap.clear();
    this.incomingDamage.reset();

    this.zeny = 0;
    this.kafra = 0;
    this.chestsOpened = 0;
    this.nextChestMessageAtMs = 0;
    this.lootGear = [];
    this.lootCards = [];
    this.lootEggs = [];
    this.noEgg = new Set<string>();
    if (config.pets) {
      for (const pet of PET_CATALOG) {
        if (config.pets.pets[pet.id]) this.noEgg.add(pet.id);
      }
    }
    this.lootJewels = [];
    this.lootBalls = [];
    this.mvpsDefeated = [];

    this.events = [];
    this.summary = null;
    if (config.stageId === 'endless') {
      const resolvedProgress =
        config.towerProgress ?? readTowerProgress(config.character['endless']) ?? undefined;
      const startFloor = config.towerStartFloor ?? resolvedProgress?.reached ?? 1;
      const maxFloor =
        config.towerMaxFloor ??
        Math.max(10, startFloor, (resolvedProgress?.best ?? 0) + 1);
      const comboReduction = Math.max(0, config.towerComboDecayReductionSec ?? 0);
      this.endless = createEndlessRuntime(startFloor, maxFloor, resolvedProgress, comboReduction, config.towerFloorsMode);
      this.combo = createComboState(this.endless.comboWindowMs);
    } else {
      this.endless = null;
    }

    const jobDef = getJob(config.character.promotion ?? config.character.job) ?? getJob(config.character.job);
    const jobRank = getJob(config.character.job)?.rank ?? 1;
    this.charJobLimit = JOB_LEVEL_CAP[jobRank];
    // 上游 Iw 將關卡門檻換成角色所在的轉職階段，再與當局職業等級比較。
    this.charJobStageCap = (script.jobCap ?? Infinity) + jobRankOffset(stageJobRank(script.stageTier)) - jobRankOffset(jobRank);
    this.playerBaseSpeed = jobDef?.speed ?? 140;

    // 1. 計算開場屬性
    this.recomputeStats(true);
    this.hp = this.stats.maxHp;
    runStartHooks(this.hookState, this.derived);

    // 2. 初始化成就 perk 次數
    this.perksLeft = { ...this.loadout.perks };

    // 3. 裝備基礎普攻技能（不佔主動技能槽）
    this.skills.push(createRuntimeSkillSlot(this.loadout.basicSkillId, true));

    // 4. 天賦賦予的起始攜帶技能
    const maxSlots = maxSkillSlotsForRank(this.derived.jobRank);
    for (const start of this.loadout.startSkills) {
      if (this.skillSlots.length >= maxSlots) break;
      if (ACTIVE_SKILL_SPECS[start.skill] && !this.skills.some((s) => s.id === start.skill)) {
        const slot = createRuntimeSkillSlot(start.skill, false);
        slot.level = Math.max(1, start.level);
        this.skills.push(slot);
        this.skillSlots.push(start.skill);
      }
    }

    // 5. 無盡之塔預選技能與初始主題事件（對齊 bundle YV / Xz）
    if (this.endless) {
      for (const skillId of config.towerProgress?.skills ?? []) {
        if (this.skillSlots.length >= maxSlots) break;
        if (!isSecondJobSkill(skillId) && ACTIVE_SKILL_SPECS[skillId] && !this.skills.some((s) => s.id === skillId)) {
          this.skills.push(createRuntimeSkillSlot(skillId, false));
          this.skillSlots.push(skillId);
        }
      }
      this.events.push({
        type: 'tower_theme',
        block: this.endless.spec.block,
        themeId: this.endless.spec.themeId,
      });
    }

    // 6. 僅供整合測試指定角色初始主動技能（未設定時不影響正式遊戲流程）
    if (config.testInitialSkills?.length) {
      for (const entry of config.testInitialSkills) {
        const id = typeof entry === 'string' ? entry : entry.id;
        const level = typeof entry === 'string' ? 1 : Math.max(1, entry.level ?? 1);
        if (this.isRunSkillAllowed(id) && ACTIVE_SKILL_SPECS[id] && !this.skills.some((s) => s.id === id)) {
          const slot = createRuntimeSkillSlot(id, false);
          slot.level = level;
          this.skills.push(slot);
          this.skillSlots.push(id);
        }
      }
    }

    // 7. 寵物發言（原作 schedule(1.2, () => petTalk.start())）
    if (this.config.character.pet) {
      const petId = this.config.character.pet;
      const sound = PET_SPEECH_SOUNDS[petId];
      this.scheduled.push({
        delayMs: 1200,
        fn: () => {
          const speech = petSpeechGreeting(this.petSpeech, this.elapsedMs, this.dead, this.petRng, sound);
          if (speech) this.emitPetSpeech(speech);
        },
      });
    }

    return this.getState();
  }

  /** 推進一個固定模擬步，並在回傳前結算可自動選取的選單。 */
  step(dtMs: number, input: BattleInput): BattleState {
    if (this.phase === BattlePhase.Victory || this.phase === BattlePhase.Defeat || this.phase === BattlePhase.Paused || this.phase === BattlePhase.Picker) {
      return this.getState();
    }

    // 允許手動打開累積升級（Bank）選單
    if (input.openBank && (this.bankedLevels > 0 || this.bankedChestCosts.length > 0)) {
      return this.openBankedPicker();
    }

    const clampedDtSec = Math.min(MAX_STEP_SEC, Math.max(0, dtMs / 1000));
    const clampedDtMs = clampedDtSec * 1000;
    if (clampedDtMs <= 0) return this.getState();

    // 1. 若玩家已死亡，倒數 1.4 秒後結算敗北
    if (this.dead) {
      this.deathTimerMs -= clampedDtMs;
      if (this.deathTimerMs <= 0) {
        this.finishBattle(false, false);
      }
      return this.getState();
    }

    // 2. 推進場內計時與排程動作
    this.coldBoltIceHitEmitted = false;
    this.elapsedMs += clampedDtMs;
    const elapsedSec = this.elapsedMs / 1000;
    this.invulnMs = Math.max(0, this.invulnMs - clampedDtMs);
    this.hitFlashMs = Math.max(0, this.hitFlashMs - clampedDtMs);
    this.attackAnimMs = Math.max(0, this.attackAnimMs - clampedDtMs);
    this.castAnimMs = Math.max(0, this.castAnimMs - clampedDtMs);
    if (this.castAnimMs <= 0) this.castElement = undefined;

    // 排程內的擊殺與本步施放的擊殺都從完整的連擊時限開始。
    tickCombo(this.combo, clampedDtMs);
    const firstNewProjectileId = this.nextEntityId;
    this.flushScheduledActions(clampedDtMs);
    this.updateDeityObjects();

    // 3. 推進增益 buff（若 agiDex 狀態變更則重算屬性）
    const hadAgiDex = this.getBuffSnapshot().agiDex;
    this.tickBuffs(clampedDtMs);
    const buffSnap = this.getBuffSnapshot();
    if (buffSnap.agiDex !== hadAgiDex) {
      this.recomputeStats(false);
    }

    // 3b. 擴充模式：推進玩家身上的異常狀態與硬控免疫倒數
    if (this.expandedContent) {
      this.tickPlayerStatuses(clampedDtMs, clampedDtSec, buffSnap);
      if (this.dead) return this.getState();
    }
    const playerStatusMods = this.getPlayerStatusModifiers();

    // 4. 玩家移動與邊界／可行走夾限
    this.updatePlayerMovement(clampedDtSec, input, buffSnap, playerStatusMods);

    // 5. 再生（持續再生、靜止／移動再生、每 5 秒 regen5）
    this.updatePlayerRegen(clampedDtSec, buffSnap, playerStatusMods);

    // 6. 連擊倒數

    // 7. 推進全技能冷卻／詠唱／釋放（硬控中完全無法施放與普攻；沉默僅保留基本攻擊）
    runTickHooks(this.buildTalentHookHost(buffSnap), clampedDtSec);
    if (!playerStatusMods?.incapacitated) {
      const skillHost = this.buildSkillHost(buffSnap);
      for (const slot of this.skills) {
        if (playerStatusMods?.cannotCastSkills && !slot.isBasic) continue;
        tickSkillSlot(slot, clampedDtMs, skillHost);
      }
    }

    // 8. 推進波次、頭目、精英、獸潮、MVP 狂暴與 Tier 3（無盡之塔由樓層系統接管）
    if (this.endless) {
      this.tickEndless(clampedDtMs, clampedDtSec);
    } else {
      tickWaveSpawner(this.waveState, {
        elapsedSec,
        dtSec: clampedDtSec,
        playerX: this.playerX,
        playerY: this.playerY,
        bounds: this.mapBounds,
        difficulty: this.difficulty,
        isStory: Boolean(this.config.isStory),
        lootGraceActive: this.victoryGraceMs !== null,
        holdThroneSpawns: this.waveState.script.stageId === 'goblin_throne'
          && this.monsters.some((monster) => this.bossAttacks.throneHoldsSpawns(monster)),
        monsters: this.monsters,
        rng: this.rng,
        nextMonsterId: () => this.nextEntityId++,
        addMonster: (monster) => {
          if (!canMonsterSprout(monster.defId, this.monsters.filter((m) => m.defId === monster.defId && !m.dead).length)) {
            return;
          }
          this.addMonster(monster);
          this.events.push({
            type: 'monster_spawn',
            monsterId: monster.id,
            defId: monster.defId,
            tier: monster.tier,
            elite: monster.elite,
            x: monster.x,
            y: monster.y,
          });
        },
        onBossAnnounce: (defId, tier, x, y) => {
          this.events.push({ type: 'boss_announce', defId, tier, x, y });
        },
        onDismissShaman: (monster) => this.killMonster(monster),
        emitBattleEvent: (event) => this.events.push(event),
        onBossEnrage: (monster) => {
          this.events.push({ type: 'boss_enrage', monsterId: monster.id, defId: monster.defId });
        },
        onAnnounce: (key, args) => {
          this.events.push({ type: 'announce', key, ...(args ? { args } : {}) });
        },
        onHordeAnnounce: (durationMs) => {
          this.events.push({ type: 'horde_announce', durationMs });
        },
        onMeteorHurtPlayer: (hpFraction) => {
          this.hurtPlayer(this.stats.maxHp * hpFraction, undefined, true, undefined, { kind: 'meteor' });
        },
        onMeteorImpact: (mx, my, radius, hpFraction) => {
          this.emitShake(150, 4);
          if (Math.hypot(this.playerX - mx, this.playerY - my) < radius) {
            this.hurtPlayer(this.stats.maxHp * hpFraction, undefined, true, undefined, { kind: 'meteor' });
          }
          // 原作 `Co.meteorRain`：落地時擊殺半徑內非頭目怪物（`h.def.boss || this.killEnemy(h)`）
          for (const target of [...this.monsters]) {
            if (target.dead || target.tier !== MonsterTier.Normal) continue;
            if (Math.hypot(target.x - mx, target.y - my) <= radius) {
              this.killMonster(target);
            }
          }
        },
        emitFx: (x, y, radius, fx, durationMs) => {
          this.events.push({ type: 'fx', x, y, radius, fx, durationMs });
        },
        emitSfx: (sound, volume) => {
          this.events.push({ type: 'sfx', sound, volume });
        },
      });
    }

    // 9. 推進怪物異常狀態與 DoT 結算
    const easyMode = this.difficulty.easy === 1;
    for (const m of this.monsters) {
      if (m.dead) continue;
      const dotTicks = tickMonsterStatuses({
        statuses: m.statuses,
        dtMs: clampedDtMs,
        stats: this.stats,
        derived: this.derived,
        buffs: buffSnap,
        monsterIsBoss: m.tier !== MonsterTier.Normal,
        easyMode,
        holdDots: this.bossAttacks.isHidden(m, this.elapsedMs),
        burnCritAdjustment: this.overflowRules ? BASE_CRIT_MULT - OVERFLOW_CRIT_BASE : 0,
        rng: this.rng,
      });
      for (const tick of dotTicks) {
        if (m.dead) break;
        this.applyRawDamageToMonster(m, tick.amount, tick.crit, tick.skillId, undefined, tick.status);
        if (tick.bleedHeal > 0) {
          this.applyBleedHeal(tick.bleedHeal);
        }
      }
    }

    // 10. 怪物移動、分離、近戰與遠程攻擊
    // 10a. 低血逃跑（原作 Co.updateEnemies：`p.def.flee && p.hp <= p.maxHp * at` → killEnemy）
    for (const monster of this.monsters) {
      if (monster.dead) continue;
      const flee = evaluateMonsterFlee({ def: monster.def, hp: monster.hp, maxHp: monster.maxHp });
      if (flee.shouldFlee) this.killMonster(monster);
    }

    updateMonstersMovementAndAttacks(this.monsters, {
      dtSec: clampedDtSec,
      dtMs: clampedDtMs,
      playerX: this.playerX,
      playerY: this.playerY,
      playerDead: this.dead || this.buffs.some(({ id }) => id === 'hidden'),
      bounds: this.mapBounds,
      navigation: this.monsterNavigation,
      nowMs: this.elapsedMs,
      difficulty: this.difficulty,
      poisonSlow: this.stats.poisonSlow,
      rng: this.rng,
      updateBossAttack: (monster) => this.bossAttacks.update(monster, {
        nowMs: this.elapsedMs,
        bounds: this.mapBounds,
        gcdMultiplier: this.endless && monster.tier === MonsterTier.Mvp ? 0.7 : 1,
        cadence: !this.endless && this.waveState.script.stageTier >= 3 && this.difficulty.bossUp === 1
          ? T3_BOSS_UP.cadence : 1,
        allowSummons: !this.endless || monster.tier !== MonsterTier.Mvp,
        endless: Boolean(this.endless),
        allowFieldOnlyAttacks: !this.endless,
        fieldStageId: this.config.isStory || this.endless ? undefined : this.waveState.script.stageId,
        playerStillMs: this.stillTimeSec * 1000,
        countMinions: this.countBossMinions,
        target: () => this.dead ? undefined : { x: this.playerX, y: this.playerY },
        pullPlayer: ({ x, y }) => this.resolvePlayerPosition(x, y, false),
        hurt: (damage, trueDamage = false, source = monster, skillKey) =>
          this.hurtPlayer(damage, source, trueDamage, undefined, { kind: 'boss', skillKey }),
        inflictPlayerStatus: (statusId, chance) => this.applyPlayerExpandedStatus(statusId, chance),
        startThroneClock: this.waveState.script.stageId === 'goblin_throne' ? () => {
          this.waveState.mvpEnrageAtSec ??= this.elapsedMs / 1000 + MVP_TIMED_WINDOW_SEC;
        } : undefined,
        geffen: {
          tier3: !this.endless && this.waveState.script.stageTier >= 3 && this.difficulty.bossUp === 1,
          enemies: this.monsters,
          enemyById: this.findBossMinion,
          maxPlayerHp: this.stats.maxHp,
          spawnMinion: (id, point, quiet) => this.spawnEncounterMinion(id, point, quiet),
          despawnMinion: (minion) => { minion.dead = true; minion.hp = 0; },
          forcePlayer: (point) => {
            this.playerX = Math.max(PLAYER_COLLISION_RADIUS, Math.min(this.mapBounds.width - PLAYER_COLLISION_RADIUS, point.x));
            this.playerY = Math.max(PLAYER_COLLISION_RADIUS, Math.min(this.mapBounds.height - PLAYER_COLLISION_RADIUS, point.y));
          },
          slowPlayer: (factor, durationMs = 400) => {
            if (this.getBuffSnapshot().slow <= factor) this.addOrRefreshBuff('slow', factor, durationMs);
          },
        },
        spawnBellGuardian: (point) => {
          const guardian = this.spawnMonsterMinion('cat_o_nine_tail', point.x, point.y, 1);
          if (guardian) {
            guardian.hp = guardian.maxHp = Math.round(guardian.maxHp * 175_000 / guardian.def.hp);
            this.events.push({ type: 'boss_announce', defId: guardian.defId, tier: 'mini', ...point });
          }
          return guardian;
        },
        emit: (event) => this.events.push(event),
        spawn: (defId, x, y) => this.spawnBossMinion(
          this.waveState.script.stageId === 'pyramid' && monster.defId === 'osiris' && defId === 'zombie' ? 'mummy' : defId,
          x, y, monster.tier, monster.id,
        ),
      }),
      isBossObject: (monster) =>
        monster.defId === 'kobold_runner' || monster.defId === 'kobold_banner' || monster.defId === 'argiope_egg'
        || monster.defId === 'tide_pillar',
      getDecoy: (monster) => {
        const vending = this.vending;
        return vending?.targets.has(monster.id) ? { x: vending.skill.x, y: vending.skill.y, speed: vending.skill.deity ? 1.4 : 1 } : undefined;
      },
      onDecoyHit: () => this.vendingMeleeHit(),
      onMonsterMeleeHit: (monster) => {
        if (monster.def.attackSound) {
          this.events.push({ type: 'sfx', sound: monster.def.attackSound, ...MONSTER_ATTACK_SFX_OPTIONS });
        }
        this.hurtPlayer(monster.damage, monster, false, undefined, { melee: true });
      },
      onMonsterRangedHit: (monster, x, y, radius, damage) => {
        if (Math.hypot(this.playerX - x, this.playerY - y) < radius) {
          this.hurtPlayer(damage, monster, false, undefined, { kind: 'ranged' });
        }
      },
      // 怪物遠程攻擊音效維持原音量（使用者要求只加大技能音效）。
      emitRangedSound: (sound) => this.events.push({ type: 'sfx', sound, ...MONSTER_ATTACK_SFX_OPTIONS }),
      onMonsterShootArrow: (monster, tx, ty, speed, range, fx) => {
        const dx = tx - monster.x;
        const dy = ty - monster.y;
        const len = Math.hypot(dx, dy) || 1;
        this.projectiles.push({
          id: this.nextEntityId++,
          skillId: `mob_${monster.defId}`,
          isBasic: false,
          owner: 'monster',
          attackerId: monster.id,
          hitSound: monster.def.ranged?.substituteAudio?.hitSound,
          x: monster.x,
          y: monster.y,
          vx: (dx / len) * speed,
          vy: (dy / len) * speed,
          radius: 14,
          pierceLeft: 0,
          ttlMs: Math.round((range / Math.max(80, speed)) * 1000),
          maxTtlMs: Math.round((range / Math.max(80, speed)) * 1000),
          rawDamage: monster.damage,
          element: 'neutral',
          fx,
          hitIds: new Set<number>(),
        });
      },
      emitGroundImpact: (x, y, radius, fx) => {
        this.events.push({ type: 'fx', x, y, radius, fx, groundSprite: { scale: 1.15, playbackRate: 2.2 } });
      },
    });

    // 10b. 卵孵化、自爆引信
    this.updateMonsterBehaviors();

    // 11. 推進投射物與碰撞判定
    this.updateProjectiles(clampedDtSec, clampedDtMs, firstNewProjectileId);

    // 12. 推進地面陣／環繞物與週期傷害／治療
    this.updateZones(clampedDtSec, clampedDtMs);

    // 13. 推進拾取物吸附與收集（若開啟寶箱選單會切換 phase 至 picker）
    if (!this.dead) {
      const chestCost = this.getChestCost();
      updatePickups(this.pickups, {
        dtSec: clampedDtSec,
        playerX: this.playerX,
        playerY: this.playerY,
        pickupRadius: this.stats.pickupRadius + buffSnap.pickup,
        canAffordChest: this.zeny >= chestCost,
        canOpenChestNow: this.phase === BattlePhase.Running,
        ...(this.config.meatPickupRules !== false && { canCollectMeat: () => this.canCollectMeat() }),
        onCollectPickup: (p) => this.collectPickup(p),
        onTryOpenChest: () => this.tryOpenChest(),
      });
      if (this.battlePet && this.phase === BattlePhase.Running) {
        updateBattlePet(this.battlePet, {
          x: this.playerX, y: this.playerY, facingX: this.facingX, facingY: this.facingY,
          dtSec: clampedDtSec, now: this.elapsedMs, bounds: this.mapBounds, pickups: this.pickups,
          pickupRadius: this.stats.pickupRadius + buffSnap.pickup,
          collect: (pickup) => this.collectPickup(pickup),
          cast: (pet) => this.castPetSignature(pet),
        });
      }
    }

    // 14. 清除已死亡的怪物與已收集的拾取物
    this.removeDeadMonsters();
    this.pickups = this.pickups.filter((p) => !p.dead);

    // 15. 檢查勝利條件（排程頭目全數登場且場上無存活頭目 → 進入 15 秒拾取寬限 → victory）
    this.checkVictoryCondition(clampedDtMs);
    this.resolveAutomaticPicker();

    return this.getState();
  }

  /** 讀取目前技能、角色數值和增益。查詢不推進模擬。 */
  getSkillTooltipStats(id: string): ReturnType<typeof skillTooltipStats> {
    const slot = this.skills.find((skill) => skill.id === id);
    return slot && skillTooltipStats(
      slot, this.skills, this.stats, this.derived, this.getBuffSnapshot(), this.difficulty.easy === 1,
      { overflowRules: this.overflowRules, multiTargetRules: this.multiTargetRules },
    );
  }

  /** 用正式技能及角色規則預算單張卡。預覽不改動技能歷程、道具槽或隨機狀態。 */
  previewPickerChoice(choice: BattlePickerChoice): PickerEffectPreview | undefined {
    const { targetId, kind, amount, aspect, rarity } = choice;
    const before = { stats: this.stats, derived: this.derived };
    if (kind === BattlePickerChoiceKind.Passive) {
      const next = this.nextPassiveBonuses(choice);
      if (!next) return undefined;
      return { player: {
        before,
        after: this.calculateStats({ ...this.passives, [targetId]: next }),
        runCardsBefore: this.playerRunCardBonuses(),
      } };
    }
    if (kind === BattlePickerChoiceKind.RunItem) {
      const slotId = this.resolveRunItemSlot(choice.descriptionKey, targetId);
      if (!slotId) return undefined;
      const slots = new Map(this.runItemSlots);
      this.chooseRunItem(slotId, targetId, amount ?? 0.1, rarity, slots);
      return { player: {
        before,
        after: this.calculateStats(this.passives, slots),
        runCardsBefore: this.playerRunCardBonuses(),
      } };
    }

    const slot = this.skills.find((skill) => skill.id === targetId);
    if (kind === BattlePickerChoiceKind.NewSkill || kind === BattlePickerChoiceKind.UpgradeSkill || kind === BattlePickerChoiceKind.Deity) {
      if (!slot && kind !== BattlePickerChoiceKind.NewSkill) return undefined;
      const projected = slot ? { ...slot, history: [...slot.history] } : createRuntimeSkillSlot(targetId, false);
      if (kind === BattlePickerChoiceKind.UpgradeSkill && aspect && amount !== undefined) {
        applySkillUpgrade(projected, { aspect, amount, rarity });
      }
      const skills = slot ? this.skills.map((skill) => skill === slot ? projected : skill) : [...this.skills, projected];
      const after = kind === BattlePickerChoiceKind.Deity
        ? this.calculateStats(this.passives, new Map(this.runItemSlots).set('skill', this.skillDeitySlot(targetId)))
        : before;
      const modified = skillTooltipStats(projected, skills, after.stats, after.derived, this.getBuffSnapshot(),
        this.difficulty.easy === 1, { overflowRules: this.overflowRules, multiTargetRules: this.multiTargetRules });
      if (modified) return { skill: { before: this.getSkillTooltipStats(targetId), after: modified } };
    }
    return undefined;
  }

  /** 提供頁面目前戰鬥及各局快捷設定的唯讀狀態。 */
  getState(): BattleState {
    const activeBossIds = this.monsters
      .filter((m) => !m.dead && (m.tier === MonsterTier.Mini || m.tier === MonsterTier.Mvp))
      .map((m) => m.id);
    const rare = this.waveState.festivalRare;
    const awaitingRare = rare?.position && !rare.spawned ? rare : undefined;
    const nextBoss = this.waveState.script.bosses[this.waveState.nextBossIndex]
      ?? (awaitingRare ? { id: FESTIVAL_RARE_BOSS, t: awaitingRare.at } : undefined);

    const player: BattlePlayerState = {
      characterId: this.config.character.id,
      name: this.config.character.name,
      jobId: this.config.character.job,
      promotionId: this.config.character.promotion,
      look: this.config.character.look,
      wornCosmetics: this.config.wornCosmetics ?? {},
      petId: this.config.character.pet,
      weaponItemId: this.loadout.weaponItemId,
      weaponType: this.loadout.weaponType,
      shieldItemId: this.loadout.shieldItemId,
      x: this.playerX,
      y: this.playerY,
      vx: this.playerVx,
      vy: this.playerVy,
      facingX: this.facingX,
      facingY: this.facingY,
      radius: PLAYER_COLLISION_RADIUS,
      hp: Math.max(0, Math.round(this.hp)),
      maxHp: this.stats.maxHp,
      shield: Math.max(0, Math.round(this.shield + (this.bastion?.remaining ?? 0))),
      level: this.level,
      exp: Math.floor(this.exp),
      expNext: this.expNext,
      pendingLevelUps: this.pendingLevelUps,
      bankedLevels: this.bankedLevels,
      ...(this.bankedChestCosts.length > 0 && { bankedChests: this.bankedChestCosts.length }),
      bankMode: this.isBankMode(),
      invulnMs: Math.round(this.invulnMs),
      hitFlashMs: Math.round(this.hitFlashMs),
      attackAnimMs: Math.round(this.attackAnimMs),
      castAnimMs: Math.round(this.castAnimMs),
      castElement: this.castElement,
      moving: this.moving,
      dead: this.dead,
      revivesLeft: Math.max(0, this.stats.revives - this.revivesUsed),
      revivesUsed: this.revivesUsed,
      stats: this.stats,
      skills: this.skills.map((slot) => {
        const gearLevel = this.derived.skillLevelSources?.[slot.id]
          ? sharedSkillUpgrades(slot, this.skills, this.derived).gearLevel : undefined;
        return toPublicSkillSlot(slot, gearLevel);
      }),
      passives: { ...this.passiveRanks },
      runItems: this.toItemKeyedRunItems(),
      runItemSlots: this.toPublicRunItemSlots(),
      needsSkillDeity: this.needsSkillDeity(),
      ...(this.getSkillDeityEntry() ? { skillDeityId: this.getSkillDeityEntry()!.item } : {}),
      skillDeityRank: this.getSkillDeityRank(),
      buffs: this.buffs.map(
        (b): BattleBuffState => ({
          id: b.id,
          value: b.id === 'bastion' ? this.bastion?.remaining ?? 0 : b.value,
          remainingMs: Math.max(0, Math.round(b.remainingMs)),
          durationMs: Math.round(b.durationMs),
          stacks: b.stacks,
        }),
      ),
      ...(this.playerStatuses.length > 0
        ? {
            statuses: this.playerStatuses.map(
              (s): BattlePlayerStatusState => ({
                id: s.id,
                remainingMs: Math.max(0, Math.round(s.remainingSec * 1000)),
                durationMs: Math.max(0, Math.round(s.durationSec * 1000)),
                stacks: s.stacks,
              }),
            ),
          }
        : {}),
      ...(Object.keys(this.playerStatusImmunityMs).length > 0
        ? {
            statusImmunityMs: Object.fromEntries(
              Object.entries(this.playerStatusImmunityMs).map(([id, ms]) => [
                id,
                Math.max(0, Math.round(ms ?? 0)),
              ]),
            ) as Partial<Record<ExpandedStatusId, number>>,
          }
        : {}),
      ...(this.expandedContent && this.yggdrasilBrewUsed ? { yggdrasilBrewUsed: true } : {}),
    };

    const loot: BattleLootLedger = {
      zeny: this.zeny,
      kafra: this.kafra,
      chestsOpened: this.chestsOpened,
      gear: [...this.lootGear],
      cards: [...this.lootCards],
      eggs: [...this.lootEggs],
      jewels: [...this.lootJewels],
      balls: [...this.lootBalls],
      mvpsDefeated: [...this.mvpsDefeated],
    };

    const damageLog = this.buildDamageLogSnapshot();

    return {
      phase: this.phase,
      ...(this.cheat && { cheat: this.cheat }),
      ...(this.overflowRules && { overflowRules: true as const }),
      ...(this.config.skillPoolRules !== false && { skillPoolRules: true as const }),
      ...(this.config.earlyExpRules !== false && { earlyExpRules: true as const }),
      ...(this.stageMixPoolRules && { stageMixPoolRules: true as const }),
      ...(this.monsterScalingRules && { monsterScalingRules: true as const }),
      ...(this.projectileTargetsRules && { projectileTargetsRules: true as const }),
      ...(this.multiTargetRules && { multiTargetRules: true as const }),
      ...(this.skillAtomsRules && { skillAtomsRules: this.skillAtomsRules }),
      ...(this.stageRampRules && { stageRampRules: true as const }),
      ...(this.config.damagePotionRules !== false && { damagePotionRules: true as const }),
      ...(this.config.chestRerollRules !== false && { chestRerollRules: true as const }),
      ...(this.deityCombatRules && { deityCombatRules: true as const }),
      ...(this.bossLootRules && { bossLootRules: true as const }),
      ...(this.affixPoolRules && { affixPoolRules: this.affixPoolRules }),
      ...(this.affixTierRules && { affixTierRules: true as const }),
      ...(this.skillLevelAffixRules && { skillLevelAffixRules: true as const }),
      ...(this.zeroDamageSkillRules && { zeroDamageSkillRules: true as const }),
      ...(this.deadTargetMultiHitRules && { deadTargetMultiHitRules: true as const }),
      ...(this.config.meatPickupRules !== false && { meatPickupRules: true as const }),
      ...(!this.config.legacyStarTide && { relicRuneRules: true as const }),
      ...(this.soulCharge > 0 && {
        soulCharge: this.soulCharge,
        soulChargeAgeMs: Math.max(0, this.elapsedMs - this.soulChargeAppliedAtMs),
      }),
      difficulty: this.difficulty,
      autoPick: this.autoSelectSkills,
      autoChest: this.autoSelectChests,
      mapBounds: this.mapBounds,
      player,
      ...(this.battlePet && { pet: battlePetView(this.battlePet) }),
      ...(this.storyActor && { storyActor: this.storyActor }),
      ...(this.vendingMachines.length > 0 && {
        vendingMachines: this.vendingMachines.map(({ id, startedMs, skill, expiresMs }) => ({
          id, x: skill.x, y: skill.y, radius: skill.lureRadius, deity: skill.deity,
          ageMs: this.elapsedMs - startedMs, remainingMs: Math.max(0, expiresMs - this.elapsedMs),
          fallProgress: Math.min(1, (this.elapsedMs - startedMs) / VENDING_LANDING_MS),
        })),
      }),
      monsters: this.monsters.map((monster) => {
        const state = toPublicMonsterState(monster);
        const attack = this.bossAttacks.view(monster, this.elapsedMs);
        return attack ? { ...state, ...attack } : state;
      }),
      projectiles: this.projectiles.map(
        (p): BattleProjectileState => ({
          id: p.id,
          skillId: p.skillId,
          owner: p.owner,
          x: p.x,
          y: p.y,
          vx: p.vx,
          vy: p.vy,
          radius: p.radius,
          angle: Math.atan2(p.vy, p.vx),
          pierceLeft: p.pierceLeft,
          ttlMs: Math.max(0, Math.round(p.ttlMs)),
          maxTtlMs: p.maxTtlMs,
          fx: p.fx,
          element: p.element,
          returning: p.returning,
        }),
      ),
      zones: this.zones.map(
        (z): BattleZoneState => ({
          id: z.id,
          skillId: z.skillId,
          owner: z.owner,
          kind: z.kind,
          x: z.x,
          y: z.y,
          radius: z.radius,
          ttlMs: Math.max(0, Math.round(z.ttlMs)),
          maxTtlMs: z.maxTtlMs,
          angle: z.orbitAngle,
          fx: z.fx,
          element: z.element,
        }),
      ),
      pickups: this.pickups.map(toPublicPickupState),
      combo: toPublicComboState(this.combo),
      wave: {
        stageId: this.waveState.script.stageId,
        mapId: this.waveState.script.mapId,
        stageTier: this.waveState.script.stageTier,
        elapsedMs: Math.round(this.elapsedMs),
        runLengthMs: this.waveState.script.runLengthSec * 1000,
        waveIndex: this.endless ? this.endless.spec.floor - 1 : this.waveState.waveIndex,
        hordeActive: this.waveState.hordeRemainingMs > 0,
        hordeRemainingMs: Math.round(this.waveState.hordeRemainingMs),
        nextBossIndex: this.waveState.nextBossIndex,
        nextBossId: nextBoss?.id ?? null,
        nextBossAtMs: nextBoss ? nextBoss.t * 1000 : null,
        activeBossIds,
        ...(awaitingRare?.position && {
          festivalRitual: {
            ...awaitingRare.position,
            elapsedMs: Math.max(0, Math.round(this.elapsedMs - awaitingRare.at * 1000 + FESTIVAL_RITUAL_MS)),
          },
        }),
        mvpEnrageAtMs:
          this.waveState.mvpEnrageAtSec !== null
            ? Math.round(this.waveState.mvpEnrageAtSec * 1000)
            : null,
        mvpEnraged: this.waveState.mvpEnraged,
        lootUntilMs: this.lootUntilMs,
        kills: this.kills,
        bossKills: this.bossKills,
        killsByMonster: { ...this.killsByMonster },
      },
      loot,
      damageLog,
      pendingPicker: this.pendingPicker,
      summary: this.summary,
      ...(this.endless ? { endless: toPublicEndlessState(this.endless) } : {}),
    };
  }

  drainEvents(): readonly BattleEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  private emitShake(durationMs: number, magnitude: number): void {
    this.events.push({ type: 'shake', durationMs, magnitude });
  }

  /** 選取手上的卡片，接著處理任何相容的自動選取。 */
  choosePickerOption(index: number): BattleState {
    this.applyPickerSelection(index);
    this.resolveAutomaticPicker();
    return this.getState();
  }

  /** 套用目前選項並開啟下一個選單，保留自動選取的迴圈控制。 */
  private applyPickerSelection(index: number): void {
    if (this.phase !== BattlePhase.Picker || !this.pendingPicker) return;
    const choice = this.pendingPicker.choices[index];
    if (!choice) return;

    const source = this.pendingPicker.source;
    this.applyPickerChoice(choice);

    if (source === 'chest') {
      this.pendingPicker = null;
      this.pendingChestCost = 0;
      if (this.isBankMode()) {
        this.openNextBankedReward();
      } else if (this.pendingLevelUps > 0) {
        this.openLevelPicker('level');
      } else {
        this.phase = 'running';
        this.invulnMs = Math.max(this.invulnMs, PICKER_SHIELD_SEC * 1000);
      }
      return;
    }

    if (source === 'bank') {
      this.bankedLevels = Math.max(0, this.bankedLevels - 1);
      this.pendingLevelUps = Math.max(0, this.pendingLevelUps - 1);
      if (this.bankedLevels > 0) {
        this.openLevelPicker('bank');
      } else if (!this.askSkillDeity()) {
        this.pendingPicker = null;
        this.phase = 'running';
        this.invulnMs = Math.max(this.invulnMs, PICKER_SHIELD_SEC * 1000);
      }
      return;
    }

    if (source === 'deity' && this.endless) {
      const themeEvent = resumeEndlessAfterPick(this.endless);
      if (themeEvent) {
        this.events.push({ type: 'tower_theme', block: themeEvent.block, themeId: themeEvent.themeId });
      }
      this.pendingPicker = null;
      this.phase = 'running';
      this.invulnMs = Math.max(this.invulnMs, PICKER_SHIELD_SEC * 1000);
      return;
    }

    if (source === 'deity') {
      this.finishSkillDeityPicker();
      return;
    }

    // 一般升級選單
    this.pendingLevelUps = Math.max(0, this.pendingLevelUps - 1);
    if (this.pendingLevelUps > 0) {
      this.openLevelPicker('level');
    } else if (!this.askSkillDeity()) {
      this.pendingPicker = null;
      this.phase = 'running';
      this.invulnMs = Math.max(this.invulnMs, PICKER_SHIELD_SEC * 1000);
    }
  }

  rerollPicker(): BattleState {
    if (this.phase !== BattlePhase.Picker || !this.pendingPicker || this.perksLeft.reroll <= 0) {
      return this.getState();
    }
    this.perksLeft.reroll -= 1;
    const source = this.pendingPicker.source;
    // 原作 rerollChest 只從寶箱池重抽，並盡量避開目前這一手；升級選單維持原本的技能池。
    const choices = source === 'chest'
      ? this.rerollChestChoices(this.pendingPicker.choices, this.chestRerollRules)
      : this.rollCurrentLevelChoices();
    this.pendingPicker = createPickerState({
      source,
      level: this.pendingPicker.level,
      chestCost: this.pendingPicker.chestCost,
      choices,
      rerollsLeft: this.perksLeft.reroll,
      rerollCardsLeft: this.perksLeft.reroll_card,
      banishesLeft: this.perksLeft.banish,
      banishUpsLeft: this.perksLeft.banish_up,
      focusesLeft: this.perksLeft.focus,
      focusedIds: this.focusedIds,
      banishedIds: this.banishedIds,
    });
    return this.getState();
  }

  /** 放逐指定技能，並只替換升級選單中的該張卡片。 */
  banishPickerOption(index: number): BattleState {
    if (this.phase !== BattlePhase.Picker || !this.pendingPicker || this.perksLeft.banish <= 0) {
      return this.getState();
    }
    const target = this.pendingPicker.choices[index];
    if (!target || target.kind === BattlePickerChoiceKind.Heal) return this.getState();

    this.perksLeft.banish -= 1;
    this.banishedIds.add(target.targetId);
    this.focusedIds.delete(target.targetId);

    const source = this.pendingPicker.source;
    const previousChoices = this.pendingPicker.choices;
    let choices: BattlePickerChoice[];
    if (source === 'chest') {
      choices = this.rollCurrentChestChoices();
    } else {
      const rolled = this.rollCurrentLevelChoices();
      const retainedIds = new Set(
        previousChoices.filter((_, choiceIndex) => choiceIndex !== index).map(({ targetId }) => targetId),
      );
      const replacement = rolled.find((choice) =>
        choice.kind !== BattlePickerChoiceKind.Heal && !retainedIds.has(choice.targetId),
      ) ?? rolled.find((choice) => choice.kind === BattlePickerChoiceKind.Heal);
      choices = replacement
        ? previousChoices.map((choice, choiceIndex) => choiceIndex === index ? replacement : choice)
        : previousChoices.filter((_, choiceIndex) => choiceIndex !== index);
    }
    this.pendingPicker = createPickerState({
      source,
      level: this.pendingPicker.level,
      chestCost: this.pendingPicker.chestCost,
      choices,
      rerollsLeft: this.perksLeft.reroll,
      rerollCardsLeft: this.perksLeft.reroll_card,
      banishesLeft: this.perksLeft.banish,
      banishUpsLeft: this.perksLeft.banish_up,
      focusesLeft: this.perksLeft.focus,
      focusedIds: this.focusedIds,
      banishedIds: this.banishedIds,
    });
    return this.getState();
  }

  focusPickerOption(index: number): BattleState {
    if (this.phase !== BattlePhase.Picker || !this.pendingPicker || this.perksLeft.focus <= 0) {
      return this.getState();
    }
    const target = this.pendingPicker.choices[index];
    if (!target || target.kind === BattlePickerChoiceKind.Heal || this.focusedIds.has(target.targetId)) {
      return this.getState();
    }
    this.perksLeft.focus -= 1;
    this.focusedIds.add(target.targetId);

    const updatedChoices = this.pendingPicker.choices.map((c) =>
      c.targetId === target.targetId ? { ...c, focused: true } : c,
    );
    this.pendingPicker = createPickerState({
      source: this.pendingPicker.source,
      level: this.pendingPicker.level,
      chestCost: this.pendingPicker.chestCost,
      choices: updatedChoices,
      rerollsLeft: this.perksLeft.reroll,
      rerollCardsLeft: this.perksLeft.reroll_card,
      banishesLeft: this.perksLeft.banish,
      banishUpsLeft: this.perksLeft.banish_up,
      focusesLeft: this.perksLeft.focus,
      focusedIds: this.focusedIds,
      banishedIds: this.banishedIds,
    });
    return this.getState();
  }

  /** 開啟已累積的獎勵，先領取已付費的寶箱，再處理一般升級。 */
  openBankedPicker(): BattleState {
    if (this.phase !== BattlePhase.Running || this.dead || !this.isBankMode()
      || (this.bankedLevels === 0 && this.bankedChestCosts.length === 0)) {
      return this.getState();
    }
    this.openNextBankedReward();
    return this.getState();
  }

  /** 依拾取順序顯示已付費的寶箱。候選內容用盡時，補發經驗並繼續處理佇列。 */
  private openNextBankedReward(): void {
    while (this.bankedChestCosts.length > 0) {
      const paid = this.bankedChestCosts.shift()!;
      const choices = this.rollCurrentChestChoices();
      if (choices.length > 0) {
        this.openChestPicker(choices, paid);
        return;
      }
      this.gainRunExp(30);
    }
    if (this.bankedLevels > 0) {
      this.openLevelPicker('bank');
    } else if (!this.askSkillDeity()) {
      this.phase = 'running';
      this.invulnMs = Math.max(this.invulnMs, PICKER_SHIELD_SEC * 1000);
    }
  }

  /** 設定單機關卡倍速，並讓快照記錄目前的 difficulty.pace。 */
  setBattleSpeed(pace: DifficultyPace): BattleState {
    this.difficulty = { ...this.difficulty, pace };
    return this.getState();
  }

  /** 檢查尚未交給畫面的掉落事件，讓加速迴圈停在展示前。 */
  hasPendingDropReveal(): boolean {
    return this.events.some((event) => event.type === 'drop_reveal');
  }

  /** 啟用後，使用已產生的選項處理目前及之後的一般升級選單。 */
  setAutoSelectSkills(value: boolean): BattleState {
    this.autoSelectSkills = value;
    if (value) this.resolveAutomaticPicker();
    return this.getState();
  }

  /** 啟用後，自動選取相容的寶箱獎勵，保留需要替換的寶箱選單。 */
  setAutoSelectChests(value: boolean): BattleState {
    this.autoSelectChests = value;
    if (value) this.resolveAutomaticPicker();
    return this.getState();
  }

  /** 依原作 dE／uE 使用手上的選項。銀行與神祇等選單交由玩家。 */
  private resolveAutomaticPicker(): void {
    while (!this.dead && this.phase === BattlePhase.Picker && this.pendingPicker) {
      const { source, choices } = this.pendingPicker;
      if (choices.length === 0) return;
      if (source === 'level' && this.autoSelectSkills && this.pendingLevelUps > 0) {
        const focused = choices.findIndex((choice) => this.focusedIds.has(choice.targetId));
        this.applyPickerSelection(focused >= 0 ? focused : Math.floor(this.rng() * choices.length));
      } else if (source === 'chest' && this.autoSelectChests) {
        const choice = autoChestChoice(choices, Object.fromEntries(this.runItemSlots), this.focusedIds, this.rng);
        if (!choice) return;
        this.applyPickerSelection(choices.indexOf(choice));
      } else {
        return;
      }
    }
  }

  /** 原作 rerollCard：單卡重抽（同技能換一個強化）。 */
  rerollCard(index: number): BattleState {
    if (this.phase !== BattlePhase.Picker || !this.pendingPicker || this.perksLeft.reroll_card <= 0) {
      return this.getState();
    }
    const target = this.pendingPicker.choices[index];
    if (!target || !canRerollCard(target)) return this.getState();
    const chestSource = this.pendingPicker.source === 'chest';
    let chosen: BattlePickerChoice | undefined;
    if (chestSource && this.chestRerollRules) {
      // 原作 rerollChestCard：只重骰同一格；抽不到不同的結果時維持原卡且不扣次數。
      if (target.kind !== BattlePickerChoiceKind.RunItem) return this.getState();
      chosen = this.rollChestSlotReplacement(target);
      if (!chosen) return this.getState();
    } else {
      // 舊續玩與舊重播維持原本的技能池重抽結果。
      const rolled = this.rollCurrentLevelChoices();
      chosen = rolled.find((c) => c.targetId === target.targetId) ?? rolled[0];
    }
    this.perksLeft.reroll_card -= 1;
    const choices = this.pendingPicker.choices.map((c, i) => (i === index && chosen ? chosen : c));
    this.pendingPicker = createPickerState({
      source: this.pendingPicker.source,
      level: this.pendingPicker.level,
      chestCost: this.pendingPicker.chestCost,
      choices,
      rerollsLeft: this.perksLeft.reroll,
      rerollCardsLeft: this.perksLeft.reroll_card,
      banishesLeft: this.perksLeft.banish,
      banishUpsLeft: this.perksLeft.banish_up,
      focusesLeft: this.perksLeft.focus,
      focusedIds: this.focusedIds,
      banishedIds: this.banishedIds,
    });
    return this.getState();
  }

  /** 原作 banishUpgrade：單項強化放逐（該強化不再出現）。 */
  banishUpgrade(index: number): BattleState {
    if (this.phase !== BattlePhase.Picker || !this.pendingPicker || this.perksLeft.banish_up <= 0) {
      return this.getState();
    }
    const target = this.pendingPicker.choices[index];
    // 原作寶箱卡沒有「放逐強化」：新規則直接忽略，避免把技能強化混進寶箱選單。
    if (this.pendingPicker.source === 'chest' && this.chestRerollRules) return this.getState();
    if (!target || !canBanishUpgrade(target)) return this.getState();
    this.perksLeft.banish_up -= 1;
    const key = `${target.targetId}:${String(target.aspect)}`;
    this.banishedIds.add(key);
    const rolled = this.rollCurrentLevelChoices();
    const replacement = rolled.find((c) => c.targetId === target.targetId && c.aspect !== target.aspect) ?? rolled[0];
    const choices = this.pendingPicker.choices.map((c, i) => (i === index && replacement ? replacement : c));
    this.pendingPicker = createPickerState({
      source: this.pendingPicker.source,
      level: this.pendingPicker.level,
      chestCost: this.pendingPicker.chestCost,
      choices,
      rerollsLeft: this.perksLeft.reroll,
      rerollCardsLeft: this.perksLeft.reroll_card,
      banishesLeft: this.perksLeft.banish,
      banishUpsLeft: this.perksLeft.banish_up,
      focusesLeft: this.perksLeft.focus,
      focusedIds: this.focusedIds,
      banishedIds: this.banishedIds,
    });
    return this.getState();
  }

  /** 手動開啟 Lv 20 技能 Deity 進化選單（對齊 `main-B5fPZH1M.js` `Co.openSkillDeity()` `@569037`）。 */
  openSkillDeityPicker(): BattleState {
    if (this.phase === BattlePhase.Running && !this.dead && this.needsSkillDeity()) {
      this.askSkillDeity();
    }
    return this.getState();
  }

  /** 選擇指定技能作為本局 Deity 進化對象（對齊 `main-B5fPZH1M.js` `Co.chooseSkillDeity(e)` `@569221`）。 */
  chooseSkillDeity(skillId: string): BattleState {
    if (!this.needsSkillDeity() || !this.skillDeityEligibleSkills().includes(skillId)) {
      return this.getState();
    }
    this.setSkillDeity(skillId);
    if (this.phase === BattlePhase.Picker && this.pendingPicker?.source === 'deity') this.finishSkillDeityPicker();
    return this.getState();
  }

  /** 金字塔選完神祇後先處理尚未選完的一般升級。 */
  private finishSkillDeityPicker(): void {
    if (this.waveState.script.stageId === 'pyramid' && !this.isBankMode() && this.pendingLevelUps > 0) {
      this.openLevelPicker('level');
      this.resolveAutomaticPicker();
    } else {
      this.pendingPicker = null;
      this.phase = 'running';
      this.invulnMs = Math.max(this.invulnMs, PICKER_SHIELD_SEC * 1000);
    }
  }

  setPaused(paused: boolean): BattleState {
    if (paused && this.phase === BattlePhase.Running) {
      this.phase = 'paused';
    } else if (!paused && this.phase === BattlePhase.Paused) {
      this.phase = 'running';
    }
    return this.getState();
  }

  abort(): BattleSummary {
    if (this.summary) return this.summary;
    this.finishBattle(false, true);
    return this.summary!;
  }

  moveStoryPlayer(x: number, y: number): BattleState {
    if (this.config.isStory && !this.summary) {
      this.storyActor = undefined;
      this.playerX = x;
      this.playerY = y;
      this.playerVx = 0;
      this.playerVy = 0;
    }
    return this.getState();
  }

  spawnStoryBoss(id: string, x: number, y: number): BattleState {
    if (!this.config.isStory || this.summary) return this.getState();
    const { script } = this.waveState;
    const boss = createRuntimeMonster({
      id: this.nextEntityId++, defId: id, x, y, elapsedSec: this.elapsedMs / 1000,
      difficulty: this.difficulty, stageTier: script.stageTier, gemExpMult: script.gemExpMult, elite: false,
    });
    if (boss?.defId === 'orc_hero' && script.stageId === 'prt_castle' && this.elapsedMs === 0) {
      this.playWeddingOrcCue(boss);
      return this.getState();
    }
    if (boss && (boss.tier === MonsterTier.Mini || boss.tier === MonsterTier.Mvp)) {
      if (boss.defId === 'high_orc') this.storyActor = undefined;
      const health = STORY_BOSS_HP[id];
      if (health) boss.maxHp = boss.hp = health;
      this.addMonster(boss);
      this.events.push({ type: 'boss_announce', defId: id, tier: boss.tier, x, y });
    }
    return this.getState();
  }

  /** main I8.highOrc @518854：過場打擊只播放演出，實戰從後續對話結束開始。 */
  playStoryHighOrcCue(phase: 'windup' | 'impact', x: number, y: number): BattleState {
    if (!this.config.isStory || this.waveState.script.stageId !== 'prt_castle' || this.summary) return this.getState();
    if (phase === 'windup') {
      const { script } = this.waveState;
      const actor = createRuntimeMonster({
        id: this.nextEntityId++, defId: 'high_orc', x, y, elapsedSec: this.elapsedMs / 1000,
        difficulty: this.difficulty, stageTier: script.stageTier, gemExpMult: script.gemExpMult, elite: false,
      });
      if (actor) {
        actor.facingX = Math.sign(this.playerX - x) || 1;
        actor.facingY = 0;
        this.storyActor = { ...toPublicMonsterState(actor), bossAttackAnimMs: 0 };
      }
    } else if (this.storyActor?.defId === 'high_orc' && this.storyActor.bossAttackAnimMs !== undefined) {
      this.storyActor = { ...this.storyActor, bossAttackAnimMs: undefined };
      this.events.push(
        { type: 'fx', x, y, radius: 38, fx: 'fx_high_orc_impact', strKey: 'fx_high_orc_impact' },
        { type: 'sfx', sound: 'ef_magnumbreak', volume: 0.7 },
      );
      this.emitShake(350, 6);
    }
    return this.getState();
  }

  private playWeddingOrcCue(orc: RuntimeMonster): void {
    const strike = this.storyActor?.defId === orc.defId;
    this.storyActor = {
      ...toPublicMonsterState(orc),
      ...(strike ? { bossAttackAnimMs: 200 } : {}),
    };
    const { x, y } = orc;
    if (strike) {
      this.events.push(
        { type: 'boss_area_fx', area: { kind: 'circle', x: x + 36, y, radius: 42 }, style: 'slash' },
        { type: 'sfx', sound: 'ef_bash', volume: 0.8 },
      );
      this.emitShake(300, 5);
    } else {
      this.events.push(
        { type: 'fx', x, y, radius: 45, fx: 'fx_smoke', strKey: 'fx_smoke' },
        { type: 'sfx', sound: 'ef_teleportation', volume: 0.6 },
      );
    }
  }

  completeStory(): BattleState {
    if (this.config.isStory && !this.summary) {
      for (const pickup of this.pickups) {
        if (!pickup.dead && pickup.kind !== BattlePickupKind.Chest) this.collectPickup(pickup, true);
      }
      this.finishBattle(true, false);
    }
    return this.getState();
  }

  /** 僅供整合測試於指定位置建立怪物並覆寫 elite / tier / isT3Unit / statuses（不影響正式遊戲）。 */
  spawnTestMonster(spec: BattleTestMonsterSpec): number | null {
    const monster = createRuntimeMonster({
      id: this.nextEntityId++,
      defId: spec.defId,
      x: spec.x,
      y: spec.y,
      elapsedSec: this.elapsedMs / 1000,
      difficulty: this.difficulty,
      stageTier: this.waveState.script.stageTier,
      gemExpMult: this.waveState.script.gemExpMult,
      elite: Boolean(spec.elite),
      isT3Unit: Boolean(spec.isT3Unit),
    });
    if (!monster) return null;
    if (spec.tier) {
      (monster as { tier: typeof spec.tier }).tier = spec.tier;
    }
    if (typeof spec.hp === 'number' && spec.hp > 0) {
      monster.hp = spec.hp;
      monster.maxHp = spec.hp;
    }
    if (typeof spec.bornAtSec === 'number') {
      monster.bornAtSec = spec.bornAtSec;
    }
    if (spec.statuses) {
      Object.assign(monster.statuses, spec.statuses);
    }
    this.addMonster(monster);
    this.events.push({
      type: 'monster_spawn',
      monsterId: monster.id,
      defId: monster.defId,
      tier: monster.tier,
      elite: monster.elite,
      x: monster.x,
      y: monster.y,
    });
    return monster.id;
  }

  /** 執行局內命令。確認目標存在後才將本局標記為作弊局。 */
  applyCheat(command: CheatCommand): string | null {
    if (this.summary || this.dead) return 'chat.command.unavailable';
    const boss = this.endless?.spec.bosses.at(-1)?.id ?? this.waveState.script.bosses.at(-1)?.id;
    if ((command.kind === 'spawn' && !getMonster(command.id)) ||
      (command.kind === 'boss' && (!boss || !getMonster(boss))) ||
      (command.kind === 'skill' && (!this.isRunSkillAllowed(command.id) || !getSkill(command.id))) ||
      (command.kind === 'item' && !command.knownMaterial && !getEquipmentById(command.id)) ||
      (command.kind === 'card' && !getCardById(command.amount))) return 'chat.command.unknownTarget';
    const previous = this.cheat;
    this.cheat = { ...previous, commands: [...new Set([...(previous?.commands ?? []), command.kind])] };
    switch (command.kind) {
      case 'lv':
        this.level = command.amount;
        this.expNext = expRequiredForLevel(this.level, this.config.earlyExpRules);
        this.exp = 0;
        this.recomputeStats(false);
        this.events.push({ type: 'level_up', level: this.level });
        break;
      case 'exp': this.gainRunExp(command.amount); break;
      case 'zeny': this.zeny = command.amount; break;
      case 'hp': this.healPlayer(this.stats.maxHp); break;
      case 'god': this.cheat = { ...this.cheat, god: !previous?.god }; break;
      case 'kill':
        for (const monster of [...this.monsters]) if (!monster.dead) this.killMonster(monster, true);
        break;
      case 'boss': this.spawnCheatMonster(boss!, 1, 'boss'); break;
      case 'spawn': this.spawnCheatMonster(command.id, command.count, command.variant); break;
      case 'skill': {
        const slot = this.skills.find(skill => skill.id === command.id) ?? createRuntimeSkillSlot(command.id, false);
        if (!this.skills.includes(slot)) {
          this.skills.push(slot);
          this.skillSlots.push(command.id);
        }
        slot.level = command.level;
        break;
      }
      case 'item':
        if (!getEquipmentById(command.id)) {
          const materials = this.cheat.materials ?? {};
          this.cheat = { ...this.cheat, materials: { ...materials, [command.id]: (materials[command.id] ?? 0) + command.count } };
          break;
        }
        for (let index = 0; index < command.count; index++) {
          this.lootGear.push(this.rollGear(`cheat-${this.nextEntityId++}`, command.id, command.quality ?? RarityIndex.Common, true));
        }
        break;
      case 'card': this.lootCards.push(command.amount); break;
      case 'stat':
        this.cheat = { ...this.cheat, attributes: { ...previous?.attributes, [command.stat]: command.amount } };
        this.recomputeStats(false);
        break;
      case 'time': this.elapsedMs = command.amount * 1000; break;
      case 'speed': this.cheat = { ...this.cheat, speed: command.amount }; break;
      case 'levelup':
        this.level += 1;
        this.exp = 0;
        this.expNext = expRequiredForLevel(this.level, this.config.earlyExpRules);
        this.pendingLevelUps += 1;
        this.recomputeStats(false);
        this.events.push({ type: 'level_up', level: this.level });
        this.openLevelPicker('level');
        break;
      case 'chest': {
        const choices = this.rollCurrentChestChoices();
        if (choices.length) {
          this.chestsOpened += 1;
          this.events.push({ type: 'chest_open' });
          this.openChestPicker(choices, 0);
        } else this.gainRunExp(30);
        break;
      }
      case 'crit': case 'double':
        this.cheat = { ...this.cheat, [command.kind]: command.amount / 100 };
        this.overflowRules = true;
        this.recomputeStats(false);
        break;
    }
    return null;
  }

  /** 使用本局階級與詞綴版本產生裝備。測試指令可指定固定品質。 */
  private rollGear(uid: string, itemId: number, quality: number, fixedQuality = false): GearInstance {
    return rollDroppedGearInstance({
      uid, itemId, quality, fixedQuality,
      tier: this.waveState.script.stageTier,
      itemLevel: Math.max(1, this.level),
      affixPoolRules: this.affixPoolRules,
      skillLevelAffixRules: this.skillLevelAffixRules ? 1 : undefined,
      ...(this.affixTierRules && { affixTierRules: 1 as const }),
      rng: this.rng,
    });
  }

  /** 在玩家附近的可行走位置生成指定怪物。 */
  private spawnCheatMonster(id: string, count: number, variant?: 'elite' | 'boss'): void {
    for (let index = 0; index < count; index++) {
      const point = pickSpawnPoint(this.playerX, this.playerY, this.mapBounds, 135, 310, this.rng);
      this.spawnTestMonster({ defId: id, ...point, elite: variant === 'elite',
        ...(variant === 'boss' && { tier: MonsterTier.Mvp }) });
    }
  }

  /** 將目前進度、難度及自動選取設定封裝為可續玩的快照。 */
  toSnapshot(savedAt = Date.now()): RunSnapshotV1 {
    const runItemMap = new Map<string, RunItemSnapshot>();
    for (const [slotId, entry] of this.runItemSlots) {
      runItemMap.set(slotId, { item: entry.item, vals: [...entry.vals], quality: entry.quality });
    }

    const killsMap = new Map<string, number>(Object.entries(this.killsByMonster));
    const dmgLog = new Map<string, Map<string, number>>();
    const dmgSince = new Map<string, number>();
    const dmgMax = new Map<string, number>();
    for (const [skillId, entry] of this.damageLogMap) {
      dmgLog.set(skillId, new Map(Object.entries(entry.byPart)));
      dmgSince.set(skillId, entry.sinceSec);
      dmgMax.set(skillId, entry.maxHit);
    }

    const pyramid = this.waveState.script.stageId === 'pyramid';
    const activeBosses = this.monsters.filter((m) => !m.dead && (m.tier === MonsterTier.Mini || m.tier === MonsterTier.Mvp));
    const bosses = activeBosses.map((m) => {
      const moonBell = this.bossAttacks.snapshotBell(m, (guardian) => activeBosses.indexOf(guardian));
      const geffenEncounter = this.bossAttacks.snapshotGeffen(m);
      const goblinThrone = this.bossAttacks.snapshotThrone(m);
      const bossTree = this.bossAttacks.captureTree(m);
      return {
        id: m.defId,
        x: m.x,
        y: m.y,
        hp: Math.round(m.hp),
        maxHp: Math.round(m.maxHp),
        ...(m.bossPhase ? { bossPhase: m.bossPhase } : {}),
        ...(m.enraged ? { enraged: true } : {}),
        ...(pyramid ? { combat: this.capturePyramidCombat(m) } : {}),
        ...(moonBell ? { moonBell } : {}),
        ...(geffenEncounter ? { geffenEncounter } : {}),
        ...(goblinThrone ? { goblinThrone } : {}),
        ...(bossTree ? { bossTree } : {}),
      };
    });

    const shamanRules = bossTreeDefinition('t3_caster')?.minRules ?? Infinity;
    const hasActiveTree = bosses.some(({ bossTree }) => bossTree !== undefined) ||
      this.monsters.some((m) => !m.dead && ((isTideElite(m) && this.bossAttacks.hasTree(m)) ||
        (isShamanCaster(m) && Number(this.bossTreeRules) >= shamanRules)));
    const activePickups = this.pickups.filter((p) => !p.dead);
    const pickups = activePickups.map((p) => ({
      kind: p.kind === BattlePickupKind.Gem ? p.gemIcon ?? gemIconForValue(p.value)
        : p.kind === BattlePickupKind.Gear ? 'loot' : p.kind === BattlePickupKind.Jewel ? 'drop' : p.kind,
      x: p.x,
      y: p.y,
      value: p.value,
      ...(pyramid ? { magnet: p.magnetizing, vacuum: p.vacuum } : {}),
      ...(p.itemId !== undefined || p.kind === BattlePickupKind.Ball ? { ref: p.itemId ?? 0 } : {}),
      ...(p.quality !== undefined ? { quality: p.quality } : {}),
      ...(p.jewelKey !== undefined ? { jewel: p.jewelKey } : {}),
      ...(p.ballIndex !== undefined ? { ball: p.ballIndex } : {}),
    }));

    return captureRunSnapshot(
      {
        stage: this.waveState.script.stageId,
        ...(this.overflowRules && { overflowRules: 1 as const }),
        ...(this.secondJobSkillRules && {
          secondJobSkillRules: 1 as const,
          endowQuake: this.buffs.find(({ id }) => id === SECOND_JOB_SKILLS.endowQuake.skill.id),
        }),
        ...(this.config.skillPoolRules !== false && { skillPoolRules: 1 as const }),
        ...(this.config.earlyExpRules !== false && { earlyExpRules: 1 as const }),
        ...(this.stageMixPoolRules && { stageMixPoolRules: 1 as const }),
        ...(this.monsterScalingRules && { monsterScalingRules: 1 as const }),
        ...(this.projectileTargetsRules && { projectileTargetsRules: 1 as const }),
        ...(this.multiTargetRules && { multiTargetRules: 1 as const }),
        ...(this.skillAtomsRules && { skillAtomsRules: this.skillAtomsRules }),
        ...((this.skillAtomsRules || hasActiveTree) && {
          skillAtomState: this.captureSkillAtoms(activeBosses, activePickups, hasActiveTree),
        }),
        ...(this.bossTreeRules && { bossTreeRules: this.bossTreeRules, bossTreeState: this.bossAttacks.captureTreeDirector(this.elapsedMs) }),
        ...(this.stageRampRules && { stageRampRules: 1 as const }),
        ...(this.config.damagePotionRules !== false && { damagePotionRules: 1 as const }),
        ...(this.config.chestRerollRules !== false && { chestRerollRules: 1 as const }),
        ...(this.deityCombatRules && { deityCombatRules: 1 as const }),
        ...(this.bossLootRules && { bossLootRules: 1 as const }),
        ...(this.affixPoolRules && { affixPoolRules: this.affixPoolRules, affixLoadout: this.affixLoadout }),
        ...(this.affixTierRules && { affixTierRules: 1 as const }),
        ...(this.skillLevelAffixRules && { skillLevelAffixRules: 1 as const }),
        ...(this.zeroDamageSkillRules && { zeroDamageSkillRules: 1 as const }),
        ...(this.deadTargetMultiHitRules && { deadTargetMultiHitRules: 1 as const }),
        ...(this.config.meatPickupRules !== false && { meatPickupRules: 1 as const }),
        ...(this.soulCharge > 0 && { soulCharge: this.soulCharge }),
        ...(this.forgeLoadout && { forgeLoadout: this.forgeLoadout }),
        ...(this.cheat && { cheat: {
          ...this.cheat, ...(this.endless && {
            towerFloor: this.endless.spec.floor, towerScore: this.endless.score,
            towerHighest: this.endless.highestClearedFloor,
          }),
        } }),
        time: Number((this.elapsedMs / 1000).toFixed(3)),
        level: this.level,
        exp: Math.floor(this.exp),
        expNext: this.expNext,
        pendingLevelUps: this.pendingLevelUps,
        ...(this.bankedChestCosts.length > 0 && { banked: this.bankedChestCosts }),
        ...(this.autoSelectSkills ? { autoPick: 1 as const } : {}),
        ...(this.autoSelectChests ? { autoChest: 1 as const } : {}),
        ...(this.skillDeityPending ? { skillDeityPending: 1 as const } : {}),
        ...(pyramid ? {
          pyramidPlayer: {
            ...capturePyramidPlayer(this.buffs, this.skills, this.invulnMs, this.pendingPicker?.source === 'deity'),
            ...(this.shield > 0 ? { shieldHp: this.shield } : {}),
            ...(this.bastion && this.bastion.expiresMs > this.elapsedMs ? {
              bastion: { remaining: this.bastion.remaining, absorbed: this.bastion.absorbed,
                remainingMs: this.bastion.expiresMs - this.elapsedMs },
            } : {}),
          },
          ...(this.difficulty.totem === 1 || this.difficulty.caster === 1 ? { pyramidModifiers: this.capturePyramidModifiers() } : {}),
          ...(this.lootUntilMs !== null ? { closeAt: this.lootUntilMs / 1000 } : {}),
        } : {}),
        hp: Math.round(this.hp),
        zeny: this.zeny,
        kills: this.kills,
        bossKills: this.bossKills,
        chestsOpened: this.chestsOpened,
        revivesUsed: this.revivesUsed,
        nextBoss: this.waveState.nextBossIndex + (this.waveState.festivalRare?.spawned ? 1 : 0),
        ...(this.waveState.festivalRare && { festivalRare: { ...this.waveState.festivalRare } }),
        mvpUntil: this.waveState.mvpEnrageAtSec ?? undefined,
        ...(this.lootUntilMs !== null ? { lootUntil: Number((this.lootUntilMs / 1000).toFixed(3)) } : {}),
        ...(this.combo.count > 0 || this.combo.best > 0
          ? {
              combo: {
                count: this.combo.count,
                tier: this.combo.tier,
                timerMs: Math.round(this.combo.timerMs),
                best: this.combo.best,
              },
            }
          : {}),
        nextEliteAt: this.waveState.nextEliteAtSec,
        difficulty: { ...this.difficulty },
        expandedContent: this.expandedContent,
        ...(this.expandedContent && this.playerStatuses.length > 0
          ? {
              playerStatuses: this.playerStatuses.map(
                (s): RunPlayerStatusSnapshot => ({
                  id: s.id,
                  remainingMs: Math.max(0, Math.round(s.remainingSec * 1000)),
                  durationMs: Math.max(0, Math.round(s.durationSec * 1000)),
                  tickAccMs: Math.max(0, Math.round(s.tickAccSec * 1000)),
                  stacks: s.stacks,
                }),
              ),
            }
          : {}),
        ...(this.expandedContent && Object.keys(this.playerStatusImmunityMs).length > 0
          ? {
              playerStatusImmunityMs: Object.fromEntries(
                Object.entries(this.playerStatusImmunityMs).map(([id, ms]) => [
                  id,
                  Math.max(0, Math.round(ms ?? 0)),
                ]),
              ),
            }
          : {}),
        ...(this.expandedContent && this.yggdrasilBrewUsed ? { yggdrasilBrewUsed: 1 as const } : {}),
        perks: {
          left: { ...this.perksLeft },
          banished: [...this.banishedIds],
          focused: [...this.focusedIds],
        },
        player: { x: this.playerX, y: this.playerY },
        charExp: {
          base: Math.round(this.charBaseExpGained),
          // 經驗折減關卡保留小數，續玩時才能重建相同的職業進度。
          job: this.waveState.script.jobCap === undefined ? Math.round(this.charJobExpGained) : this.charJobExpGained,
          level: this.charTrackBaseLevel,
          exp: this.config.character.exp,
        },
        weapons: this.skills.map((s) => ({
          id: s.id,
          history: s.history.map((h) => ({ ...h })),
          ...(s.id === SECOND_JOB_SKILLS.sightrasher.skill.id && s.castingMs > 0 && s.groundCast && {
            sightrasherCast: { remainingMs: s.castingMs, totalMs: s.castingTotalMs, ground: s.groundCast },
          }),
          ...(this.overflowRules && { overflow: {
            cooldownMs: Math.max(0, s.cooldownMs), maxCooldownMs: s.maxCooldownMs,
            casts: s.casts, echoes: s.echoes,
          } }),
        })),
        slots: [...this.skillSlots],
        passives: Object.entries(this.passives),
        passiveRank: Object.entries(this.passiveRanks),
        runItems: runItemMap,
        runLoot: this.lootGear.map((gear) => ({ ...gear, id: gear.itemId ?? gear['id'] })),
        runCards: [...this.lootCards],
        runEggs: [...this.lootEggs],
        runJewels: [...this.lootJewels],
        runBalls: [...this.lootBalls],
        mvpsKilled: [...this.mvpsDefeated],
        bosses,
        pickups,
        killsBy: killsMap,
        dmgLog,
        dmgSince,
        dmgMax,
        incomingDamage: this.incomingDamage.snapshot(),
      },
      savedAt,
      {
        hand: savePickerHand(this.pendingPicker),
        levelUp: this.phase === BattlePhase.Picker,
        openingChest: this.pendingPicker?.source === 'chest',
        bankOpen: this.pendingPicker?.source === 'bank',
        openingCost: this.pendingChestCost,
      },
    );
  }

  /** 等待中的工作及持續技能保留命中需要的實體。已結束的普攻沿用原續玩範圍。 */
  private captureSkillAtoms(bosses: readonly RuntimeMonster[], pickups: readonly RuntimePickup[], force = false) {
    if (!force && !this.skills.some((slot) => !slot.isBasic && getSkillProgram(slot.id, this.skillAtomsRules || 0)) &&
      !this.scheduled.some((item) => 'atom' in item) && !this.projectiles.some((projectile) => projectile.skillAtom) &&
      !(this.skillAtomsRules === 4 && this.zones.some((zone) => zone.skillId === 'call_spirits'))) {
      return undefined;
    }
    const groups = new Map<DamageNumberSeries, number>();
    const tasks = this.scheduled.flatMap((item) => {
      if (!('atom' in item)) return [];
      const series = 'source' in item.atom ? item.atom.source.series
        : item.atom.kind === 'hitFeedback' ? item.atom.event.numberSeries : undefined;
      if (series && !groups.has(series)) groups.set(series, groups.size);
      return [{ ...item, seriesGroup: series ? groups.get(series) : undefined }];
    });
    return {
      version: 1, seed: this.seed >>> 0, rng: this.rng.capture?.(),
      elapsedMs: this.elapsedMs, hp: this.hp, exp: this.exp, nextEntityId: this.nextEntityId,
      facingX: this.facingX, facingY: this.facingY, aimX: this.aimX, aimY: this.aimY,
      spawnAcc: this.waveState.spawnAcc, mvpClearUntilSec: this.waveState.mvpClearUntilSec,
      nextHordeAtSec: Number.isFinite(this.waveState.nextHordeAtSec) ? this.waveState.nextHordeAtSec : undefined,
      tasks, bossIds: bosses.map(({ id }) => id), pickupIds: pickups.map(({ id }) => id),
      monsters: this.monsters.filter((m) => !m.dead).map((m) => ({
        id: m.id, defId: m.defId, x: m.x, y: m.y, hp: m.hp, maxHp: m.maxHp, bornAtSec: m.bornAtSec,
        elite: m.elite, isT3Unit: m.isT3Unit, radius: m.radius, scale: m.scale, exp: m.exp, gemMult: m.gemMult,
        damage: m.damage, baseDamage: m.baseDamage, speedMult: m.speedMult, hitFlashMs: m.hitFlashMs,
        vx: m.vx, vy: m.vy, kx: m.kx, ky: m.ky, facingX: m.facingX, facingY: m.facingY,
        mvpClearAtSec: m.mvpClearAtSec, mvpSummon: m.mvpSummon, summonerId: m.summonerId,
        combat: { v: 1, ...capturePyramidMonster(m) },
        ...((isTideElite(m) || isShamanCaster(m)) && { bossTree: this.bossAttacks.captureTree(m) }),
      })),
      zones: this.zones.filter((zone) => zone.skillId === 'summon_flora' ||
        (this.skillAtomsRules === 4 && zone.skillId === 'call_spirits')).map((zone) => ({
        ...zone, trapTriggers: undefined, healPerTick: undefined, wallSpin: undefined,
        sightPulse: undefined, nextSightPulseMs: undefined,
      })),
      ...(this.skillAtomsRules && this.skillAtomsRules >= 2 && { projectiles: this.captureAtomProjectiles() }),
      player: capturePyramidPlayer(this.buffs, this.skills, this.invulnMs, this.pendingPicker?.source === 'deity'),
    };
  }

  /** 保存原子發出的投射物。拖曳中的目標以怪物 ID 表示。 */
  private captureAtomProjectiles() {
    return this.projectiles.flatMap((projectile) => {
      if (!projectile.skillAtom || projectile.owner !== 'player') return [];
      const { hitIds, carry, owner: _owner, attackerId: _attacker, hitSound: _sound, skillAtom: _atom, ...fields } = projectile;
      return [{
        ...fields, hitIds: [...hitIds],
        carry: carry && { kind: carry.kind, multiplier: carry.multiplier,
          targets: Array.from(carry.targets, ([monster, offset]) => ({ id: monster.id, ...offset })) },
      }];
    });
  }

  /** 先恢復穩定 ID，再恢復既有優先序、傷害預留及一次施放共用的浮字身分。 */
  private restoreSkillAtoms(saved: import('zod').infer<typeof skillAtomSnapshotSchema>): void {
    this.facingX = saved.facingX;
    this.facingY = saved.facingY;
    this.aimX = saved.aimX;
    this.aimY = saved.aimY;
    this.waveState.spawnAcc = saved.spawnAcc;
    this.waveState.mvpClearUntilSec = saved.mvpClearUntilSec;
    if (saved.nextHordeAtSec !== undefined) this.waveState.nextHordeAtSec = saved.nextHordeAtSec;
    for (const { combat, bossTree, ...unit } of saved.monsters) {
      const existing = this.monstersById.get(unit.id);
      if (existing && existing.defId !== unit.defId) continue;
      const monster = existing ?? createRuntimeMonster({
        ...unit, elapsedSec: unit.bornAtSec, difficulty: this.difficulty,
        stageTier: this.waveState.script.stageTier, gemExpMult: this.waveState.script.gemExpMult,
      });
      if (!monster) continue;
      Object.assign(monster, unit);
      restorePyramidMonster(monster, combat);
      if (!existing) this.addMonster(monster);
      if (bossTree && (isTideElite(monster) || isShamanCaster(monster))) {
        this.bossAttacks.restoreTree(monster, bossTree, this.elapsedMs,
          this.config.isStory || this.endless ? undefined : this.waveState.script.stageId);
      }
    }
    this.monsters.sort((a, b) => a.id - b.id);
    this.zones.push(...saved.zones);
    if (this.skillAtomsRules && this.skillAtomsRules >= 2) {
      for (const { hitIds, carry, ...fields } of saved.projectiles ?? []) {
        const targets: ProjectileCarry['targets'] = new Map();
        for (const { id, x, y } of carry?.targets ?? []) {
          const monster = this.monstersById.get(id);
          if (monster) targets.set(monster, { x, y });
        }
        this.projectiles.push({ ...fields, owner: 'player', skillAtom: true, hitIds: new Set(hitIds),
          carry: carry && { kind: carry.kind, multiplier: carry.multiplier, targets } });
      }
    }
    const groups = new Map<number, DamageNumberSeries>();
    for (const { delayMs, atom, seriesGroup } of saved.tasks) {
      if (atom.kind === 'projectile') {
        if (this.skillAtomsRules && this.skillAtomsRules >= 2) this.atomHost.schedule(delayMs, atom);
        continue;
      }
      if (!('source' in atom)) {
        if (this.skillAtomsRules === 4) {
          const series = atom.kind === 'hitFeedback' ? atom.event.numberSeries : undefined;
          const shared = seriesGroup === undefined ? series : groups.get(seriesGroup) ?? series;
          if (seriesGroup !== undefined && shared) groups.set(seriesGroup, shared);
          this.atomHost.schedule(delayMs, atom.kind === 'hitFeedback' && shared
            ? { ...atom, event: { ...atom.event, numberSeries: shared } } : atom);
        }
        continue;
      }
      const source = atom.source;
      if (seriesGroup !== undefined && source.series) {
        const previous = groups.get(seriesGroup) ?? source.series;
        groups.set(seriesGroup, previous);
        source.series = previous;
      }
      if (atom.kind === 'impact' && atom.reservation !== undefined) this.atomHost.reserve(atom.aim.id, atom.reservation);
      this.atomHost.schedule(delayMs, atom);
    }
  }

  /** 還原本局已儲存的選項及規則版本。缺少版本時以舊規則續玩。 */
  fromSnapshot(snapshot: RunSnapshotV1, config: BattleInitConfig): BattleState {
    const restored = restoreRunSnapshot(snapshot);
    const snap = restored.snapshot;
    const pyramid = snap.stage === 'pyramid';
    const directorState = (snap.bossTreeRules === 1 || snap.bossTreeRules === 2 || snap.bossTreeRules === 3 || snap.bossTreeRules === 4 || snap.bossTreeRules === 5 || snap.bossTreeRules === 6 || snap.bossTreeRules === 7 || snap.bossTreeRules === 8 || snap.bossTreeRules === 9 || snap.bossTreeRules === 10 || snap.bossTreeRules === 11 || snap.bossTreeRules === 12) && snap.stage !== 'endless'
      ? bossDirectorSnapshotSchema.parse(snap.bossTreeState) : undefined;
    const bossDirector = directorState && Math.abs(directorState.elapsedMs - snap.time * 1000) < 0.501
      ? directorState : undefined;
    const parsedAtoms = (snap.skillAtomsRules !== undefined || !!bossDirector) && skillAtomSnapshotSchema.safeParse(snap.skillAtomState);
    const savedAtoms = parsedAtoms && parsedAtoms.success && Math.abs(parsedAtoms.data.elapsedMs - snap.time * 1000) < 0.501
      ? parsedAtoms.data : undefined;

    const restoredDifficulty = snap.difficulty
      ? normalizeDifficulty(snap.difficulty as Partial<DifficultyConfig>)
      : config.difficulty;

    const locked = snap.forgeLoadout;
    const lockedGear = locked?.gear.filter(isGearInstance);
    const compatible = locked && lockedGear && lockedGear.length === locked.gear.length &&
      Object.values(locked.equipped).every((uid) => lockedGear.some((gear) => gear.uid === uid));
    this.init({
      ...config,
      ...(compatible && { character: { ...config.character, equipped: locked.equipped, runeWordChoice: locked.runeWordChoice },
        stash: { ...config.stash, inventory: lockedGear } }),
      forgeSkillRules: Boolean(compatible),
      legacyStarTide: Boolean(compatible && locked.relicRuneRules !== 1),
      stageId: snap.stage,
      ...(savedAtoms && { seed: savedAtoms.seed }),
      towerStartFloor: snap.cheat?.towerFloor ?? config.towerStartFloor,
      overflowRules: snap.overflowRules === 1,
      secondJobSkillRules: snap.secondJobSkillRules === 1,
      skillPoolRules: snap.skillPoolRules === 1,
      earlyExpRules: snap.earlyExpRules === 1,
      stageMixPoolRules: snap.stageMixPoolRules === 1,
      monsterScalingRules: snap.monsterScalingRules === 1,
      projectileTargetsRules: snap.projectileTargetsRules === 1,
      multiTargetRules: snap.multiTargetRules === 1,
      skillAtomsRules: snap.skillAtomsRules ?? false,
      bossTreeRules: bossDirector ? snap.bossTreeRules : false,
      stageRampRules: snap.stageRampRules === 1,
      damagePotionRules: snap.damagePotionRules === 1,
      chestRerollRules: snap.chestRerollRules === 1,
      deityCombatRules: snap.deityCombatRules === 1,
      bossLootRules: snap.bossLootRules === 1,
      affixPoolRules: snap.affixPoolRules ?? false,
      affixTierRules: snap.affixTierRules === 1,
      skillLevelAffixRules: snap.skillLevelAffixRules === 1,
      affixLoadout: snap.affixLoadout,
      zeroDamageSkillRules: snap.zeroDamageSkillRules === 1,
      deadTargetMultiHitRules: snap.deadTargetMultiHitRules === 1,
      meatPickupRules: snap.meatPickupRules === 1,
      difficulty: restoredDifficulty,
      expandedContent:
        typeof snap.expandedContent === 'boolean'
          ? snap.expandedContent
          : Boolean(config.expandedContent),
    });

    this.cheat = snap.cheat;
    if (this.endless && snap.cheat) {
      this.endless.score = snap.cheat.towerScore ?? 0;
      this.endless.highestClearedFloor = snap.cheat.towerHighest ?? 0;
    }
    this.elapsedMs = savedAtoms?.elapsedMs ?? Math.max(0, snap.time * 1000);
    if (bossDirector) this.bossAttacks.restoreTreeDirector(bossDirector);
    if (savedAtoms?.rng) this.rng = savedAtoms.rng.mode === 'lcg'
      ? createBattleReplayRng(savedAtoms.rng.state) : createMulberry32(savedAtoms.rng.state);
    const endow = snap.endowQuake;
    if (this.secondJobSkillRules && endow && endow.remainingMs > 0 && endow.value > 0) {
      this.addOrRefreshBuff(SECOND_JOB_SKILLS.endowQuake.skill.id, endow.value, endow.remainingMs);
    }
    this.level = Math.max(1, snap.level ?? 1);
    this.exp = Math.max(0, savedAtoms && Math.floor(savedAtoms.exp) === snap.exp ? savedAtoms.exp : snap.exp ?? 0);
    this.expNext = snap.expNext ?? expRequiredForLevel(this.level, this.config.earlyExpRules);
    this.pendingLevelUps = Math.max(0, snap.pendingLevelUps ?? 0);
    this.autoSelectSkills = snap.autoPick === 1;
    this.autoSelectChests = snap.autoChest === 1;
    this.skillDeityPending = snap.skillDeityPending === 1;
    this.soulCharge = this.deityCombatRules && typeof snap.soulCharge === 'number' && Number.isSafeInteger(snap.soulCharge)
      ? Math.max(0, snap.soulCharge) : 0;
    this.soulChargeAppliedAtMs = this.elapsedMs;
    this.bankedLevels = this.isBankMode() ? this.pendingLevelUps : 0;
    if (this.isBankMode() && Array.isArray(snap.banked)) {
      this.bankedChestCosts = snap.banked
        .filter((cost): cost is number => typeof cost === 'number' && Number.isFinite(cost) && cost >= 0)
        .slice(0, 200);
    }
    this.zeny = Math.max(0, snap.zeny ?? 0);
    this.kills = Math.max(0, snap.kills ?? 0);
    this.bossKills = Math.max(0, snap.bossKills ?? 0);
    this.chestsOpened = Math.max(0, snap.chestsOpened ?? 0);
    this.revivesUsed = Math.max(0, snap.revivesUsed ?? 0);
    this.waveState.nextBossIndex = Math.max(0, snap.nextBoss ?? 0);
    this.waveState.t3CasterTimerSec = (Math.floor(snap.time / T3_CASTER_INTERVAL_SEC) + 1) * T3_CASTER_INTERVAL_SEC;
    if (snap.stage === 'louyang') {
      const scriptedBossCount = this.waveState.script.bosses.length;
      const rareWasSpawned = this.waveState.nextBossIndex > scriptedBossCount
        || snap.bosses.some((boss) => boss['id'] === FESTIVAL_RARE_BOSS)
        || Boolean(snap.mvpsKilled?.includes(FESTIVAL_RARE_BOSS));
      this.waveState.festivalRare = restoreFestivalRare(snap.festivalRare, rareWasSpawned);
      this.waveState.nextBossIndex = Math.min(scriptedBossCount, this.waveState.nextBossIndex);
    }
    this.waveState.waveIndex = findCurrentWave(this.waveState.script, snap.time).index;
    const savedMvpUntil = snap.mvpUntil ?? null;
    this.waveState.mvpEnrageAtSec = snap.stage === 'goblin_throne' && (savedMvpUntil ?? 0) < THRONE_FINAL_AT_MS / 1000
      ? null : savedMvpUntil;
    if (this.waveState.festivalRare?.position) this.waveState.mvpEnrageAtSec = null;
    if (typeof snap.lootUntil === 'number' && Number.isFinite(snap.lootUntil)) {
      this.lootUntilMs = Math.round(snap.lootUntil * 1000);
      this.victoryGraceMs = Math.max(0, this.lootUntilMs - this.elapsedMs);
    }
    if (snap.combo && typeof snap.combo === 'object') {
      const c = snap.combo;
      if (typeof c['count'] === 'number') this.combo.count = Math.max(0, Math.trunc(c['count']));
      if (typeof c['tier'] === 'number') this.combo.tier = Math.max(0, Math.trunc(c['tier']));
      if (typeof c['timerMs'] === 'number') this.combo.timerMs = Math.max(0, c['timerMs']);
      if (typeof c['best'] === 'number') this.combo.best = Math.max(this.combo.count, Math.trunc(c['best']));
    }
    if (snap.nextEliteAt !== undefined) {
      this.waveState.nextEliteAtSec = snap.nextEliteAt;
    }

    for (const id of Object.keys(this.perksLeft) as PerkId[]) {
      this.perksLeft[id] = readPerkCount(snap.perks?.['left'], id, this.perksLeft[id]);
    }
    const banished = snap.perks?.['banished'];
    if (Array.isArray(banished)) for (const id of banished) if (typeof id === 'string') this.banishedIds.add(id);
    const focused = snap.perks?.['focused'];
    if (Array.isArray(focused)) for (const id of focused) if (typeof id === 'string') this.focusedIds.add(id);

    const { isWalkable, width, height } = this.mapBounds;
    const point = pyramid && isWalkable
      ? nearestWalkablePoint(isWalkable, width, height, snap.player.x, snap.player.y) : snap.player;
    this.playerX = point.x;
    this.playerY = point.y;
    this.battlePet = createBattlePet(config.character.pet, config.pets, this.playerX, this.playerY, this.mapBounds, this.elapsedMs);
    this.charBaseExpGained = snap.charExp.base ?? 0;
    this.charJobExpGained = snap.charExp.job ?? 0;
    this.charTrackBaseLevel = snap.charExp.level ?? config.character.level;
    if (this.waveState.script.jobCap !== undefined) {
      this.advanceCharacterJob(this.charJobExpGained);
    }

    // 還原技能槽與升級歷程
    this.skills = [];
    for (const w of snap.weapons) {
      if (!this.isRunSkillAllowed(w.id)) continue;
      const isBasic = w.id === this.loadout.basicSkillId || Boolean(ACTIVE_SKILL_SPECS[w.id]?.tags.includes('basic'));
      const slot = createRuntimeSkillSlot(w.id, isBasic);
      for (const rawEntry of w.history) {
        if (rawEntry && typeof rawEntry === 'object') {
          const entry = rawEntry as BattleSkillUpgradeEntry;
          if (entry.aspect && typeof entry.amount === 'number') {
            applySkillUpgrade(slot, migrateUpgradeEntry(entry));
          }
        }
      }
      if (this.overflowRules) restoreOverflowWeapon(w['overflow'], slot);
      if (w.id === SECOND_JOB_SKILLS.sightrasher.skill.id) this.restoreSightrasherCast(slot, w['sightrasherCast']);
      this.skills.push(slot);
    }
    if (!this.skills.some((s) => s.isBasic)) {
      this.skills.unshift(createRuntimeSkillSlot(this.loadout.basicSkillId, true));
    }

    const pyramidPlayer = pyramid ? restorePyramidPlayer(snap.pyramidPlayer, this.skills) : undefined;
    if (savedAtoms && !pyramidPlayer) {
      const caster = restorePyramidPlayer(savedAtoms.player, this.skills);
      this.buffs = caster.buffs;
      this.invulnMs = caster.shieldMs;
    }
    if (pyramidPlayer) {
      this.buffs = pyramidPlayer.buffs;
      this.invulnMs = pyramidPlayer.shieldMs;
      const player = snapshotRecord(snap.pyramidPlayer);
      this.shield = nonNegativeNumber(player?.['shieldHp']);
      const bastion = snapshotRecord(player?.['bastion']);
      const remaining = nonNegativeNumber(bastion?.['remaining']);
      const remainingMs = nonNegativeNumber(bastion?.['remainingMs']);
      if (remaining > 0 && remainingMs > 0) {
        this.bastion = { remaining, absorbed: nonNegativeNumber(bastion?.['absorbed']), expiresMs: this.elapsedMs + remainingMs };
      }
    }
    this.skillSlots = snap.slots.filter((s): s is string => typeof s === 'string' && this.isRunSkillAllowed(s));

    // 還原被動技能
    this.passives = {};
    for (const [id, value] of snap.passives) {
      if (typeof id !== 'string') continue;
      const spec = PASSIVE_SKILL_SPECS[id];
      if (!spec) continue;
      if (typeof value === 'number' && Number.isFinite(value)) {
        this.passives[id] = value;
        continue;
      }
      const record = snapshotRecord(value);
      if (!record) continue;
      this.passives[id] = Object.fromEntries(Object.keys(spec.stats).flatMap((stat) => {
        const bonus = record[stat];
        return typeof bonus === 'number' && Number.isFinite(bonus) ? [[stat, bonus]] : [];
      }));
    }
    this.passiveRanks = {};
    for (const pair of snap.passiveRank) {
      if (typeof pair[0] === 'string' && typeof pair[1] === 'number') {
        this.passiveRanks[pair[0]] = pair[1];
      }
    }

    // 還原局內道具（相容原作槽位鍵 `{ item, vals, quality }` 與舊版道具鍵 `[itemId, { vals }]`）
    this.runItemSlots.clear();
    for (const [key, entry] of restored.runItems) {
      const vals = entry.vals.filter((v): v is number => typeof v === 'number');
      const rawItem = typeof entry['item'] === 'string' ? entry['item'] : key;
      const rawQuality = typeof entry['quality'] === 'number' ? Math.max(0, Math.trunc(entry['quality'])) : 0;
      const slotId = this.resolveRunItemSlot(key, rawItem);
      if (slotId) {
        this.runItemSlots.set(slotId, { item: rawItem, vals, quality: rawQuality });
      }
    }

    // 還原戰利品與統計
    this.lootGear = snap.runLoot.map((g) => g as unknown as GearInstance);
    this.lootCards = [...snap.runCards];
    this.lootEggs = [...(snap.runEggs ?? [])];
    for (const eggItemId of this.lootEggs) {
      for (const pet of PET_CATALOG) {
        if (pet.egg === eggItemId) this.noEgg.add(pet.id);
      }
    }
    this.lootJewels = (snap.runJewels ?? []).filter((j): j is string => typeof j === 'string');
    this.lootBalls = [...festivalBallsFromSnapshot(snap)];
    this.mvpsDefeated = [...(snap.mvpsKilled ?? [])];

    this.killsByMonster = {};
    for (const [mobId, count] of restored.killsBy) {
      this.killsByMonster[mobId] = count;
    }

    this.damageLogMap.clear();
    this.incomingDamage.restore(snap.incomingDamage);
    for (const [skillId, parts] of restored.dmgLog) {
      const byPart: Record<string, number> = {};
      let total = 0;
      for (const [part, val] of parts) {
        byPart[part] = val;
        total += val;
      }
      this.damageLogMap.set(skillId, {
        skillId,
        totalDamage: total,
        hits: total > 0 ? 1 : 0,
        kills: 0,
        maxHit: restored.dmgMax.get(skillId) ?? total,
        sinceSec: restored.dmgSince.get(skillId) ?? 0,
        byPart,
      });
    }

    // 還原場上 Boss 與拾取物
    const reachable = pyramid && isWalkable
      ? connectedWalkablePoints(isWalkable, width, height, this.playerX, this.playerY) : undefined;
    const restoredBosses: (RuntimeMonster | undefined)[] = [];
    const bossIds = savedAtoms?.bossIds.length === snap.bosses.length ? savedAtoms.bossIds : [];
    const pickupIds = savedAtoms?.pickupIds.length === snap.pickups.length ? savedAtoms.pickupIds : [];
    if (savedAtoms) this.nextEntityId = savedAtoms.nextEntityId;
    for (const [index, b] of snap.bosses.entries()) {
      const defId = typeof b['id'] === 'string' ? b['id'] : null;
      if (!defId) continue;
      const x = typeof b['x'] === 'number' && Number.isFinite(b['x']) ? b['x'] : this.playerX + 320;
      const y = typeof b['y'] === 'number' && Number.isFinite(b['y']) ? b['y'] : this.playerY;
      const position = reachable ? nearestWalkablePoint(reachable, width, height, x, y) : { x, y };
      const boss = createRuntimeMonster({
        id: bossIds[index] ?? this.nextEntityId++,
        defId,
        stats: this.waveState.script.bosses.find(({ id }) => id === defId)?.stats,
        ...position,
        elapsedSec: snap.time,
        difficulty: this.difficulty,
        stageTier: this.waveState.script.stageTier,
        gemExpMult: this.waveState.script.gemExpMult,
        elite: false,
      });
      if (boss) {
        if (typeof b['maxHp'] === 'number') boss.maxHp = Math.max(1, b['maxHp']);
        if (typeof b['hp'] === 'number') boss.hp = Math.max(1, Math.min(boss.maxHp, b['hp']));
        const bossPhase = b['bossPhase'];
        if (typeof bossPhase === 'number' && Number.isSafeInteger(bossPhase) && bossPhase > 0) {
          boss.bossPhase = bossPhase;
        }
        if (b['enraged'] === true) boss.enraged = true;
        if (pyramid) this.restorePyramidCombat(boss, b['combat']);
        restoredBosses[index] = boss;
        this.addMonster(boss);
      }
    }
    restoredBosses.forEach((boss, index) => {
      if (!boss) return;
      this.bossAttacks.restoreTree(boss, snap.bosses[index]?.['bossTree'], this.elapsedMs,
        this.config.isStory || this.endless ? undefined : this.waveState.script.stageId);
      this.bossAttacks.resumeBell(boss, snap.bosses[index]?.['moonBell'], this.elapsedMs, restoredBosses,
        Boolean(this.endless));
      if (snap.stage === 'goblin_throne') this.bossAttacks.resumeThrone(boss, snap.bosses[index]?.['goblinThrone']);
      if (!this.bossAttacks.hasTree(boss)) {
        this.bossAttacks.resumeGeffen(boss, snap.bosses[index]?.['geffenEncounter'], this.elapsedMs,
          (id, point, quiet) => this.spawnEncounterMinion(id, point, quiet));
      }
    });

    if (pyramid) {
      const shamanRules = bossTreeDefinition('t3_caster')?.minRules ?? Infinity;
      const haveSavedShamans = Number(this.bossTreeRules) >= shamanRules &&
        savedAtoms?.monsters.some(({ defId, isT3Unit }) => defId === 't3_caster' && isT3Unit === true);
      this.restorePyramidModifiers(snap, reachable, haveSavedShamans);
      if (this.lootUntilMs === null && typeof snap.closeAt === 'number' && Number.isFinite(snap.closeAt) && snap.closeAt >= 0
        && snap.bosses.length === 0 && this.waveState.nextBossIndex >= this.waveState.script.bosses.length) {
        this.lootUntilMs = Math.max(this.elapsedMs, snap.closeAt * 1000);
        this.victoryGraceMs = this.lootUntilMs - this.elapsedMs;
      }
    }

    for (const [index, p] of snap.pickups.entries()) {
      const rawKind = p['kind'];
      const gemIcon = isGemIcon(rawKind) ? rawKind : undefined;
      const kind = gemIcon ? 'gem' : rawKind === 'loot' ? 'gear' : rawKind === 'drop' ? 'jewel' : rawKind;
      if (typeof kind !== 'string' || !RUN_PICKUP_KINDS.has(kind)) continue;
      if (pyramid && (![p['x'], p['y']].every((value) => typeof value === 'number' && Number.isFinite(value))
        || (p['value'] !== undefined && nonNegativeNumber(p['value'], -1) < 0))) continue;
      const itemId = p['ref'] ?? p['itemId'];
      const jewel = p['jewel'] ?? p['jewelKey'];
      const ball = p['ball'] ?? p['ballIndex'];
      this.pickups.push({
        id: pickupIds[index] ?? this.nextEntityId++,
        kind: kind as RuntimePickup['kind'],
        x: typeof p['x'] === 'number' ? p['x'] : this.playerX,
        y: typeof p['y'] === 'number' ? p['y'] : this.playerY,
        value: typeof p['value'] === 'number' ? p['value'] : 0,
        ...(gemIcon && { gemIcon }),
        itemId: typeof itemId === 'number' ? itemId : undefined,
        quality: typeof p['quality'] === 'number' ? p['quality'] : undefined,
        jewelKey: typeof jewel === 'string' ? jewel : undefined,
        ballIndex: ball === 0 || ball === 1 || ball === 2 ? ball : undefined,
        magnetizing: pyramid && (p['magnet'] === true || (p['vacuum'] === undefined && this.lootUntilMs !== null && kind !== 'chest')),
        vacuum: pyramid && (p['vacuum'] === true || (p['vacuum'] === undefined && this.lootUntilMs !== null && kind !== 'chest')),
        dead: false,
      });
      if (kind === 'egg' && typeof itemId === 'number') {
        for (const pet of PET_CATALOG) {
          if (pet.egg === itemId) this.noEgg.add(pet.id);
        }
      }
    }

    // 重算屬性並還原 HP
    this.recomputeStats(false);
    this.hp = Math.max(1, Math.min(this.stats.maxHp, savedAtoms && Math.round(savedAtoms.hp) === snap.hp ? savedAtoms.hp : snap.hp ?? this.stats.maxHp));
    if (savedAtoms) this.restoreSkillAtoms(savedAtoms);
    restoredBosses.forEach((boss, index) => {
      if (!boss || !this.bossAttacks.hasTree(boss) || boss.defId !== 'kobold_leader') return;
      this.bossAttacks.resumeGeffen(boss, snap.bosses[index]?.['geffenEncounter'], this.elapsedMs,
        (id, point, quiet) => this.spawnEncounterMinion(id, point, quiet), this.findBossMinion);
    });

    // 擴充模式：還原玩家異常狀態、硬控免疫倒數與天地樹果釀觸發狀態
    this.playerStatuses = [];
    this.playerStatusImmunityMs = {};
    this.yggdrasilBrewUsed = this.expandedContent && snap.yggdrasilBrewUsed === 1;
    if (this.expandedContent) {
      const validIds = new Set<string>(EXPANDED_STATUS_IDS);
      if (Array.isArray(snap.playerStatuses)) {
        for (const entry of snap.playerStatuses) {
          if (
            typeof entry.id === 'string' &&
            validIds.has(entry.id) &&
            typeof entry.remainingMs === 'number' &&
            Number.isFinite(entry.remainingMs) &&
            entry.remainingMs > 0
          ) {
            const id = entry.id as ExpandedStatusId;
            const remainingSec = entry.remainingMs / 1000;
            const durationSec =
              typeof entry.durationMs === 'number' && Number.isFinite(entry.durationMs) && entry.durationMs > 0
                ? entry.durationMs / 1000
                : Math.max(remainingSec, getExpandedStatus(id).baseDurationSec);
            const tickAccSec =
              typeof entry.tickAccMs === 'number' && Number.isFinite(entry.tickAccMs) && entry.tickAccMs >= 0
                ? entry.tickAccMs / 1000
                : 0;
            const stacks =
              typeof entry.stacks === 'number' && Number.isFinite(entry.stacks) && entry.stacks >= 1
                ? Math.trunc(entry.stacks)
                : 1;
            this.playerStatuses.push({ id, remainingSec, durationSec, tickAccSec, stacks });
          }
        }
      }
      if (snap.playerStatusImmunityMs && typeof snap.playerStatusImmunityMs === 'object') {
        for (const [id, ms] of Object.entries(snap.playerStatusImmunityMs)) {
          if (validIds.has(id) && typeof ms === 'number' && Number.isFinite(ms) && ms > 0) {
            this.playerStatusImmunityMs[id as ExpandedStatusId] = ms;
          }
        }
      }
    }

    const hand = loadPickerHand(snap.hand);
    if (hand) {
      this.pendingPicker = createPickerState({
        ...hand,
        choices: hand.choices
          .filter((choice) => this.isRunSkillAllowed(choice.targetId))
          .map((choice) => this.restorePassivePickerChoice(choice)),
        rerollsLeft: this.perksLeft.reroll,
        rerollCardsLeft: hand.rerollCardsLeft ?? this.perksLeft.reroll_card,
        banishesLeft: this.perksLeft.banish,
        banishUpsLeft: hand.banishUpsLeft ?? this.perksLeft.banish_up,
        focusesLeft: this.perksLeft.focus,
        focusedIds: this.focusedIds,
        banishedIds: this.banishedIds,
      });
      this.phase = 'picker';
      this.pendingChestCost = hand.source === 'chest' ? hand.chestCost ?? 0 : 0;
    } else if (!(pyramidPlayer?.deityOpen && this.askSkillDeity()) && this.pendingLevelUps > 0 && !this.isBankMode()) {
      this.openLevelPicker('level');
    }
    this.resolveAutomaticPicker();
    return this.getState();
  }

  /** 舊快照的被動升級可能只存第一項效果，續戰時依已保存的選擇和累積值補全。 */
  private restorePassivePickerChoice(choice: BattlePickerChoice): BattlePickerChoice {
    if (choice.kind !== BattlePickerChoiceKind.Passive || (this.passiveRanks[choice.targetId] ?? 0) === 0) return choice;
    const spec = PASSIVE_SKILL_SPECS[choice.targetId];
    if (!spec) return choice;
    const current = passiveBonuses(spec.stats, this.passives[choice.targetId]);
    const bonuses = choice.passiveBonuses ?? rollPassiveBonuses(spec.stats, choice.amount ?? 1);
    return { ...choice, lines: passiveUpgradeLines(bonuses, current) };
  }

  /** 組合限時狀態和頭目冷卻。續玩時丟棄場上未結算的招式事件。 */
  private capturePyramidCombat(monster: RuntimeMonster) {
    return {
      v: 1,
      ...capturePyramidMonster(monster),
      ...this.bossAttacks.snapshotPyramidBrain(monster, this.elapsedMs),
    };
  }

  /** 先還原已生效的頭目狀態，再建立控制器及剩餘冷卻。 */
  private restorePyramidCombat(monster: RuntimeMonster, raw: unknown): void {
    restorePyramidMonster(monster, raw);
    recomputeMonsterT3Damage(monster);
    this.bossAttacks.resumePyramidBrain(monster, raw, this.elapsedMs, this.difficulty.bossUp === 1);
  }

  /** 記錄兩種詞綴單位、生成時程，以及每座圖騰尚未發出脈衝的時間。 */
  private capturePyramidModifiers() {
    const seconds = this.elapsedMs / 1000;
    const active = this.monsters.filter((monster) => monster.isT3Unit && !monster.dead);
    /** 擷取重新建立單位所需的現行數值。 */
    const captureUnit = (monster: RuntimeMonster) => ({
      id: monster.defId, x: monster.x, y: monster.y, hp: monster.hp, maxHp: monster.maxHp,
      damage: monster.baseDamage, speedMult: monster.speedMult, combat: this.capturePyramidCombat(monster),
    });
    return {
      v: 1,
      minute: Math.floor(seconds / 60),
      mvp: this.waveState.script.bosses.slice(0, this.waveState.nextBossIndex).some(({ id }) => getMonster(id)?.tier === MonsterTier.Mvp),
      nextTotemAt: Number.isFinite(this.waveState.t3TotemTimerSec) ? this.waveState.t3TotemTimerSec : null,
      nextCasterAt: Number.isFinite(this.waveState.t3CasterTimerSec) ? this.waveState.t3CasterTimerSec : null,
      totems: active.filter((monster) => monster.defId === 't3_totem').map((monster) => ({
        ...captureUnit(monster), pulseIn: Math.max(0, (monster.pyramidTotemPulseAtSec ?? seconds) - seconds),
      })),
      casters: active.filter((monster) => monster.defId === 't3_caster').map(captureUnit),
    };
  }

  /** 從尚未發生的詞綴輪次續玩。舊快照無法推定的場上單位維持空白。 */
  private restorePyramidModifiers(snapshot: RunSnapshotV1, reachable: BattleMapBounds['isWalkable'], haveSavedShamans = false): void {
    const { width, height } = this.mapBounds;
    const saved = snapshotRecord(snapshot.pyramidModifiers);
    const valid = saved?.['v'] === 1;
    const seconds = this.elapsedMs / 1000;
    const nextOddMinute = (Math.floor((seconds + 60) / T3_CASTER_INTERVAL_SEC) * T3_CASTER_INTERVAL_SEC) + 60;
    this.waveState.t3TotemTimerSec = valid ? nonNegativeNumber(saved['nextTotemAt'], nextOddMinute) : nextOddMinute;
    if (valid) this.waveState.t3CasterTimerSec = nonNegativeNumber(saved['nextCasterAt'], this.waveState.t3CasterTimerSec);
    if (saved?.['mvp'] === true
      || this.waveState.script.bosses.slice(0, this.waveState.nextBossIndex).some(({ id }) => getMonster(id)?.tier === MonsterTier.Mvp)) {
      this.waveState.t3TotemTimerSec = this.waveState.t3CasterTimerSec = Infinity;
      return;
    }
    if (!valid) return;
    for (const [enabled, key, id] of [
      [this.difficulty.totem, 'totems', 't3_totem'],
      [this.difficulty.caster, 'casters', 't3_caster'],
    ] as const) {
      const units = saved[key];
      if (enabled !== 1 || !Array.isArray(units) || (key === 'casters' && haveSavedShamans)) continue;
      for (const raw of units.slice(0, Math.ceil(this.waveState.script.runLengthSec / T3_CASTER_INTERVAL_SEC))) {
        const unit = snapshotRecord(raw);
        if (unit?.['id'] !== id) continue;
        const x = nonNegativeNumber(unit['x'], -1);
        const y = nonNegativeNumber(unit['y'], -1);
        const hp = nonNegativeNumber(unit['hp']);
        const maxHp = nonNegativeNumber(unit['maxHp']);
        if (x < 0 || x >= width || y < 0 || y >= height || !hp || !maxHp) continue;
        const position = reachable ? nearestWalkablePoint(reachable, width, height, x, y) : { x, y };
        if (reachable && !reachable(position.x, position.y)) continue;
        const monster = createRuntimeMonster({
          id: this.nextEntityId++, defId: id, ...position, elapsedSec: seconds, difficulty: this.difficulty,
          stageTier: this.waveState.script.stageTier, gemExpMult: this.waveState.script.gemExpMult, elite: true, isT3Unit: true,
        });
        if (!monster) continue;
        monster.maxHp = maxHp;
        monster.hp = Math.min(hp, maxHp);
        monster.baseDamage = nonNegativeNumber(unit['damage'], monster.baseDamage);
        monster.speedMult = Math.min(10, nonNegativeNumber(unit['speedMult'], monster.speedMult));
        if (id === 't3_totem') monster.pyramidTotemPulseAtSec = seconds + Math.min(10, nonNegativeNumber(unit['pulseIn']));
        this.restorePyramidCombat(monster, unit['combat']);
        this.addMonster(monster);
      }
    }
  }

  // ── 內部輔助方法 ──────────────────────────────────────────────────────────

  private isBankMode(): boolean {
    // 原作 `get banking(){return this.difficulty.bank===1&&!this.isStory&&!this.endless}`。
    return this.difficulty.bank === 1 && !this.config.isStory && !this.endless;
  }

  /** 以同一套規則計算正式戰鬥或預覽的角色數值。 */
  private calculateStats(
    passives: Readonly<Record<string, PassiveProgress>> = this.passives,
    slots = this.runItemSlots,
  ): ComputedBattleStats {
    const computed = computeBattleStats({
      character: this.cheat?.attributes ? {
        ...this.config.character, stats: { ...this.config.character.stats, ...this.cheat.attributes },
      } : this.config.character,
      stash: this.config.stash,
      pets: this.config.pets,
      achievementProgress: this.config.achievementProgress,
      activePerks: this.config.activePerks,
      runLevel: this.level,
      passives,
      runItems: this.toItemKeyedRunItems(slots),
      agiDexBuff: this.getBuffSnapshot().agiDex,
      overflowRules: this.overflowRules,
      forgeSkillRules: this.config.forgeSkillRules,
      legacyStarTide: this.config.legacyStarTide,
      skillLevelAffixRules: this.skillLevelAffixRules,
      easyMode: this.difficulty.easy === 1,
      expandedContent: this.expandedContent,
      secondJobSkillRules: this.secondJobSkillRules,
    });
    const baseStats = this.endless
      ? applyTowerUpgradesToStats(computed.stats, this.endless.towerUps)
      : computed.stats;
    const stats = this.cheat ? {
      ...baseStats, critChance: this.cheat.crit ?? baseStats.critChance,
      doubleChance: this.cheat.double ?? baseStats.doubleChance,
    } : baseStats;
    const entry = this.getSkillDeityEntry(slots);
    return {
      ...computed,
      ...(entry ? this.statsWithSkillDeity({ stats, derived: computed.derived }, entry.item, entry.vals.length) : { stats }),
    };
  }

  /** 更新實際屬性，並按最大生命值的變動調整剩餘生命。 */
  private recomputeStats(initial: boolean): void {
    const prevMaxHp = initial ? 0 : this.stats?.maxHp ?? 0;
    this.syncSkillDeity();
    const computed = this.calculateStats();
    this.stats = computed.stats;
    this.derived = computed.derived;
    this.loadout = computed.loadout;

    if (!initial && prevMaxHp > 0) {
      if (this.stats.maxHp > prevMaxHp) {
        this.hp += this.stats.maxHp - prevMaxHp;
      }
      this.hp = Math.min(this.hp, this.stats.maxHp);
    }
  }

  /**
   * 整理角色資訊視窗的四欄分項（角色自帶／裝備加成／局內加成／總計）。
   *
   * 以戰鬥實際使用的 `this.stats` 當總計，因此無盡之塔強化與神祇修正造成的差額
   * 會落在局內欄，畫面上的總計永遠等於戰鬥真正套用的數值。
   */
  statBreakdown(): readonly BattleStatBreakdownRow[] {
    return buildBattleStatBreakdown({
      character: this.config.character,
      stash: this.config.stash,
      pets: this.config.pets,
      achievementProgress: this.config.achievementProgress,
      activePerks: this.config.activePerks,
      runLevel: this.level,
      passives: this.passives,
      runItems: this.toItemKeyedRunItems(),
      agiDexBuff: this.getBuffSnapshot().agiDex,
      overflowRules: this.overflowRules,
      easyMode: this.difficulty.easy === 1,
      expandedContent: this.expandedContent,
      battleStats: this.stats,
    });
  }

  /**
   * 角色資訊視窗的攻擊速度分項（使用者 2026-12-09）。
   *
   * 以普攻間隔換算 ASPD：角色自帶與裝備階段重跑 `computeBattleStats()`，
   * 總計直接取戰鬥實際使用的普攻間隔，因此畫面顯示的 ASPD 就是戰鬥值。
   * 沒有普攻槽或未啟用溢出規則時回傳 null。
   */
  attackSpeedBreakdown(): {
    readonly row: AttackSpeedRow;
    readonly baseAttacksPerSecond: number;
    readonly attacksPerSecond: number;
    /** 逾時普攻換來的傷害倍率；未溢出時省略。 */
    readonly overflowDamageMultiplier?: number;
  } | null {
    const basic = this.skills.find((slot) => slot.isBasic);
    const spec = basic ? getActiveSkillSpec(basic.id) : undefined;
    if (!basic || !spec || !this.overflowRules) return null;

    const { baseOnly, withGear } = computeStatStages({
      character: this.config.character,
      stash: this.config.stash,
      pets: this.config.pets,
      achievementProgress: this.config.achievementProgress,
      activePerks: this.config.activePerks,
      runLevel: this.level,
      passives: this.passives,
      runItems: this.toItemKeyedRunItems(),
      agiDexBuff: this.getBuffSnapshot().agiDex,
      overflowRules: this.overflowRules,
      easyMode: this.difficulty.easy === 1,
      expandedContent: this.expandedContent,
    });

    const buffs = this.getBuffSnapshot();
    const { up } = sharedSkillUpgrades(basic, this.skills, this.derived);
    const overflowFor = (stats: BattlePlayerStats, withBuffs: boolean) => {
      const { cdBonus } = computeEffectiveSkillMod(basic, spec, stats, this.derived, this.difficulty.easy === 1, up);
      return basicAttackOverflowForStats(spec, stats, withBuffs ? buffs : EMPTY_BUFF_SNAPSHOT, cdBonus);
    };

    // 角色自帶＝武器基礎攻速再加上自身 AGI 的加速（使用者 2026-12-09）；
    // 裝備欄取「有裝備」相對「無裝備」的差（含裝備 AGI 與冷卻縮減），
    // 其餘加速（天賦、等級、升級卡、料理、祝福、臨時增益）都算在局內加成欄。
    const selfInterval = 1000 * spec.cdBase * hasteFactor(AGI_HASTE_PER_POINT * baseOnly.agi);
    const unmounted = overflowFor(baseOnly, false);
    const gear = overflowFor(withGear, false);
    const total = overflowFor(this.stats, true);
    return {
      row: buildAttackSpeedRow(selfInterval, unmounted.cooldownMs, gear.cooldownMs, total.cooldownMs),
      baseAttacksPerSecond: attacksPerSecondFromIntervalMs(selfInterval),
      attacksPerSecond: attacksPerSecondFromIntervalMs(total.cooldownMs),
      ...(total.damageMultiplier > 1 && { overflowDamageMultiplier: total.damageMultiplier }),
    };
  }

  private getBuffSnapshot(): ActiveBuffSnapshot {
    if (this.buffs.length === 0) return EMPTY_BUFF_SNAPSHOT;
    const snap = { ...EMPTY_BUFF_SNAPSHOT };
    for (const b of this.buffs) {
      switch (b.id) {
        case 'damage':
          snap.damage += b.value;
          break;
        case 'morale':
          snap.morale += b.value;
          break;
        case 'blessing':
          snap.blessing += b.value;
          break;
        case 'dodgeDmg':
          snap.dodgeDmg += b.value;
          break;
        case 'ambush':
          snap.ambush += b.value;
          break;
        case 'crit':
          snap.crit += b.value;
          break;
        case 'trueSight':
          snap.trueSight += b.value;
          break;
        case 'lifesteal':
          snap.lifesteal += b.value;
          break;
        case 'flee':
          snap.flee = Math.max(snap.flee, b.value);
          break;
        case 'armor':
          snap.armor += b.value;
          break;
        case 'reduction':
          snap.reduction += b.value;
          break;
        case 'soulWard':
          snap.soulWard += b.value;
          break;
        case 'brace':
          snap.brace = Math.max(snap.brace, b.value);
          break;
        case 'immune':
          snap.immune = true;
          break;
        case 'haste':
          snap.haste += b.value;
          break;
        case 'adrenaline':
          snap.adrenaline += b.value;
          break;
        case 'speed':
          snap.speed += b.value;
          break;
        case 'slow':
          snap.slow = Math.max(snap.slow, b.value);
          break;
        case 'regen':
          snap.regen += b.value;
          break;
        case 'pickup':
          snap.pickup += b.value;
          break;
        case 'agiDex':
          snap.agiDex += b.value;
          break;
        case 'kaizel':
          snap.kaizel = true;
          break;
        case 'kaupe':
          snap.kaupeCharges += b.stacks;
          break;
        case 'autoguard':
          snap.autoguard = Math.max(snap.autoguard, b.value);
          break;
        case 'fervor':
          snap.fervorCharges += b.stacks;
          break;
        case 'bashGuard':
          snap.bashGuard = Math.max(snap.bashGuard, b.value);
          break;
        case 'wallRage':
          snap.wallRage = Math.max(snap.wallRage, b.value);
          break;
        case 'lastBreath':
          snap.lastBreath = Math.max(snap.lastBreath, b.value);
          break;
        case 'hindsight':
          snap.hindsight = true;
          break;
        case 'enchant_poison':
          snap.enchantPoison = true;
          break;
        case 'safetywall':
          snap.safetywallCharges += b.stacks;
          break;
        case 'kaahi':
          snap.kaahi = true;
          break;
        case 'grace':
          snap.grace += b.value;
          break;
        case 'drum':
          snap.drumActive = true;
          break;
        case 'siegfried':
          snap.siegActive = true;
          break;
        case 'impositio':
          snap.impoActive = true;
          break;
        case 'magnificat':
          snap.magniActive = true;
          break;
        case 'quicken':
          snap.quickenActive = true;
          break;
        case 'wp':
          snap.wpActive = true;
          break;
        case 'cp':
          snap.cpActive = true;
          break;
        default:
          break;
      }
    }
    return snap;
  }

  private addOrRefreshBuff(id: string, value: number, durationMs: number, stacks = 1): void {
    const existing = this.buffs.find((b) => b.id === id);
    if (existing) {
      existing.value = Math.max(existing.value, value);
      existing.remainingMs = Math.max(existing.remainingMs, durationMs);
      existing.durationMs = Math.max(existing.durationMs, durationMs);
      existing.stacks = Math.max(existing.stacks, stacks);
    } else {
      this.buffs.push({ id, value, remainingMs: durationMs, durationMs, stacks });
    }
    if (id === 'agiDex') {
      this.recomputeStats(false);
    }
  }

  private tickBuffs(dtMs: number): void {
    for (let i = this.buffs.length - 1; i >= 0; i--) {
      const b = this.buffs[i]!;
      b.remainingMs -= dtMs;
      if (b.remainingMs <= 0 || b.stacks <= 0) {
        this.buffs.splice(i, 1);
      }
    }
  }

  /** 先篩出本步到期項目。工作新增的排程最早在下一步執行。 */
  private flushScheduledActions(dtMs: number): void {
    const due = this.dueActions;
    let write = 0;
    for (let i = 0; i < this.scheduled.length; i++) {
      const item = this.scheduled[i]!;
      item.delayMs -= dtMs;
      // 60 Hz 的分數步長不得把 250 ms 之類的整步延遲推遲一格。
      if (item.delayMs <= 1e-6) due.push(item);
      else this.scheduled[write++] = item;
    }
    this.scheduled.length = write;
    for (const item of due) {
      if ('atom' in item) runSkillAtomTask(item.atom, this.atomHost);
      else item.fn();
    }
    due.length = 0;
  }

  /** 依角色狀態與輸入投影位移，點地移動至多前進到目前路徑點。 */
  private updatePlayerMovement(
    dtSec: number,
    input: BattleInput,
    buffs: ActiveBuffSnapshot,
    statusMods?: AggregatedStatusModifiers,
  ): void {
    if (this.deityDash) {
      this.advanceDeityDash(dtSec);
      return;
    }
    if (statusMods?.incapacitated) {
      this.playerVx = 0;
      this.playerVy = 0;
      this.moving = false;
      this.stillTimeSec += dtSec;
      return;
    }
    let mx = Number.isFinite(input.moveX) ? input.moveX : 0;
    let my = Number.isFinite(input.moveY) ? input.moveY : 0;
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }

    const slowResistHalf =
      this.expandedContent && (this.derived.ext['slowResistHalf'] ?? 0) > 0;
    const effectiveBuffSlow = slowResistHalf ? buffs.slow * 0.5 : buffs.slow;
    const effectiveStatusMoveMult = statusMods
      ? slowResistHalf
        ? 1 - (1 - statusMods.moveSpeedMult) * 0.5
        : statusMods.moveSpeedMult
      : 1;

    const speed =
      this.playerBaseSpeed *
      MOVE_SPEED_SCALE *
      this.stats.speedMult *
      (1 + buffs.speed) *
      Math.max(0.25, 1 - effectiveBuffSlow) *
      effectiveStatusMoveMult *
      (this.buffs.some(({ id }) => id === 'hidden') ? 1.3 : 1);

    this.playerVx = mx * speed;
    this.playerVy = my * speed;
    this.moving = len > 0.01;
    this.stillTimeSec = this.moving ? 0 : this.stillTimeSec + dtSec;

    if (this.moving) {
      this.facingX = mx / (len || 1);
      this.facingY = my / (len || 1);
    }

    if (input.aimX !== undefined && input.aimY !== undefined) {
      const aimLen = Math.hypot(input.aimX, input.aimY);
      if (aimLen > 0.01) {
        this.aimX = input.aimX / aimLen;
        this.aimY = input.aimY / aimLen;
      }
    } else if (this.moving) {
      this.aimX = this.facingX;
      this.aimY = this.facingY;
    }

    const requested = Math.hypot(this.playerVx, this.playerVy) * dtSec;
    const stepSec = input.waypointDistance !== undefined && requested > input.waypointDistance
      ? dtSec * input.waypointDistance / requested : dtSec;
    this.resolvePlayerPosition(this.playerX + this.playerVx * stepSec, this.playerY + this.playerVy * stepSec);
  }

  /** 套用場地邊界及行走格碰撞。拉扯與衝鋒在牆前停下。 */
  private resolvePlayerPosition(x: number, y: number, slide = true): void {
    const pad = PLAYER_COLLISION_RADIUS;
    const to = {
      x: Math.max(pad, Math.min(this.mapBounds.width - pad, x)),
      y: Math.max(pad, Math.min(this.mapBounds.height - pad, y)),
    };
    const position = sweepGroundMotion(this.mapBounds, { x: this.playerX, y: this.playerY }, to, slide);
    this.playerX = position.x;
    this.playerY = position.y;
  }

  private updatePlayerRegen(
    dtSec: number,
    buffs: ActiveBuffSnapshot,
    statusMods?: AggregatedStatusModifiers,
  ): void {
    if (statusMods?.blockNaturalRegen) return;
    const perSec =
      this.stats.regen +
      buffs.regen +
      (this.stillTimeSec > STILL_THRESHOLD_SEC ? this.stats.regenStill : this.stats.regenMoving);
    if (perSec > 0 && this.hp < this.stats.maxHp) {
      this.healPlayer(perSec * dtSec, false);
    }

    this.regen5TimerSec -= dtSec;
    if (this.regen5TimerSec <= 0) {
      this.regen5TimerSec = REGEN5_INTERVAL_SEC;
      if (this.stats.regen5 > 0) {
        this.healPlayer(this.stats.regen5);
      }
    }
  }

  /** 依場上順序結算脈衝，重用候選緩衝。傷害可能產生新實體，不納入已開始的波次。 */
  private damageSkillAtomArea(
    source: AtomDamageSource, x: number, y: number, radius: number, options: Parameters<SkillAtomImpactHost['damageArea']>[4],
  ): void {
    const depth = this.atomAreaDepth++;
    const targets = this.atomAreaTargets[depth] ??= [];
    try {
      const cone = options?.cone;
      for (const monster of this.monsters) {
        const reach = radius + monster.radius;
        const dx = monster.x - x;
        const dy = monster.y - y;
        if (dx * dx + dy * dy <= reach * reach && this.canTargetMonster(monster) &&
            (!cone || inSkillCone(x, y, monster.x, monster.y, cone.angle, cone.halfAngle))) targets.push(monster);
      }
      if (options?.thunderstormWave !== undefined && targets.length > 0) {
        const impact = thunderstormImpactSound(options.thunderstormWave);
        this.atomHost.emitSfx(impact.sound, impact.volume, impact.limit);
      }
      if (targets.length === 0) return;
      const hit = { monster: targets[0]!, rawDamage: source.rawDamage, skillId: source.skillId,
        isBasic: source.isBasic, element: source.element, hitFlags: source.hitFlags,
        hitContext: source.hitContext, numberSeries: source.series, fromX: x, fromY: y, part: options?.part };
      for (const monster of targets) {
        hit.monster = monster;
        this.damageMonsterWithPipeline(hit);
      }
    } finally {
      targets.length = 0;
      this.atomAreaDepth--;
    }
  }

  /** 依實體 ID 查詢可被當前技能命中的活怪。 */
  private findSkillEnemyById(id: number): SkillTargetRef | null {
    const monster = this.monstersById.get(id);
    return monster && this.canTargetMonster(monster) ? this.toSkillTargetRef(monster) : null;
  }

  /** 釋放該發元素箭的估計傷害，其他發仍保留自己的額度。 */
  private releaseBoltDamage(monster: RuntimeMonster, amount: number): void {
    const remaining = (this.incomingBoltDamage.get(monster) ?? 0) - amount;
    if (remaining > 0.000001) this.incomingBoltDamage.set(monster, remaining);
    else this.incomingBoltDamage.delete(monster);
  }

  /** 由技能共用傷害流程結算命中。已不可受擊的目標略過。 */
  private dealSkillDamage(params: Parameters<SkillExecutionHost['dealDirectDamage']>[0]): void {
    const target = this.monstersById.get(params.targetId);
    if (!target || !this.canTargetMonster(target)) return;
    if (params.finalDamage) {
      if (params.hitFlags) this.applyDeityStatus(target.id, params.skillId, params.hitFlags, params.fromX, params.fromY);
      this.applyRawDamageToMonster(target, Math.max(1, Math.round(params.rawDamage)), false,
        params.skillId, params.element, undefined, params.part);
      return;
    }
    this.damageMonsterWithPipeline({
      monster: target,
      rawDamage: params.rawDamage,
      skillId: params.skillId,
      part: params.part,
      numberSeries: params.numberSeries,
      feedbackDelayMs: params.feedbackDelayMs,
      skillAtom: params.skillAtom,
      hitContext: params.hitContext,
      isBasic: params.isBasic,
      element: params.element,
      hitFlags: params.hitFlags,
      fromX: params.fromX,
      fromY: params.fromY,
    });
  }

  /** 登記投射物與對應的發射回饋。技能原子與舊執行器共用命中流程。 */
  private spawnSkillProjectile(p: SkillProjectileSpawn): void {
    const vortex = Number(p.hitFlags?.['vortex'] ?? 0);
    const drag = Number(p.hitFlags?.['drag'] ?? 0);
    // 原作 main Co.vortexGather。渦流最多移動 600 單位。
    const ttlMs = vortex > 0 ? Math.min(p.ttlMs, 600_000 / Math.hypot(p.vx, p.vy)) : p.ttlMs;
    const carry: ProjectileCarry | undefined = vortex > 0 || drag > 0
      ? { kind: vortex > 0 ? 'vortex' : 'drag', multiplier: vortex || drag, targets: new Map() }
      : undefined;
    const projectile: RuntimeProjectile = {
      id: this.nextEntityId++,
      ...(p.skillAtom && { skillAtom: true }),
      skillId: p.skillId,
      isBasic: p.isBasic,
      owner: 'player',
      x: p.x,
      y: p.y,
      vx: p.vx,
      vy: p.vy,
      radius: p.radius,
      pierceLeft: p.pierce,
      ttlMs,
      maxTtlMs: ttlMs,
      carry,
      rawDamage: p.rawDamage,
      element: p.element,
      fx: p.fx,
      hitFlags: p.hitFlags,
      hitContext: p.hitContext,
      returning: p.returning,
      shakeOnShieldEnd: p.leadShield,
      hitIds: new Set<number>(),
    };
    this.projectiles.push(projectile);
    if (p.leadShield) {
      this.emitShake(180, 6);
      this.events.push(
        { type: 'fx', x: p.x, y: p.y, radius: p.radius, fx: 'fx_shield_bash_launch', durationMs: 380 },
        { type: 'sfx', sound: 'ef_magnumbreak', volume: skillCastVolume('ef_magnumbreak', 0.35), limit: 2 },
      );
    }
  }

  /** 將新舊技能特效交給相同的視覺事件及震動規則。 */
  private emitSkillFx(
    x: number, y: number, radius: number, fx: string, durationMs: number | undefined, target?: SkillPoint,
  ): void {
    this.events.push({
      type: 'fx', x, y, radius, fx, durationMs,
      ...(target && { targetX: target.x, targetY: target.y }),
    });
    if (fx === 'fx_bash_slam') this.events.push({
      type: 'boss_area_fx', area: { kind: 'circle', x, y, radius }, style: 'charge',
    });
    const shake = SKILL_EFFECT_SHAKES[fx];
    if (shake) this.emitShake(...shake);
  }

  /** 建立技能執行所需的戰鬥動作，並將音效送入同一場戰鬥的事件佇列。 */
  private buildSkillHost(buffs: ActiveBuffSnapshot): SkillExecutionHost {
    return {
      playerX: this.playerX,
      playerY: this.playerY,
      playerHp: this.hp,
      playerMaxHp: this.stats.maxHp,
      facingX: this.facingX,
      facingY: this.facingY,
      aimX: this.aimX,
      aimY: this.aimY,
      stats: this.stats,
      derived: this.derived,
      buffs,
      easyMode: this.difficulty.easy === 1,
      overflowRules: this.overflowRules,
      deityCombatRules: this.deityCombatRules,
      zeroDamageSkillRules: this.zeroDamageSkillRules,
      deadTargetMultiHitRules: this.deadTargetMultiHitRules,
      projectileTargetsRules: this.projectileTargetsRules,
      multiTargetRules: this.multiTargetRules,
      skillAtoms: this.skillAtomsRules ? this.atomHost : undefined,
      skillAtomsRules: this.skillAtomsRules || undefined,
      rng: this.rng,
      secondJobSkillRules: this.secondJobSkillRules,
      sharedSkillUpgrades: (slot) => sharedSkillUpgrades(slot, this.skills, this.derived),
      deityRank: (skillId) => this.deityRankFor(skillId),
      takeSoulCharge: () => {
        const charges = this.soulCharge;
        this.soulCharge = 0;
        return charges;
      },
      chainProvoked: (radius, durationMs) => this.chainProvoked(radius, durationMs),
      castFrostDiverBolt: (targetId) => this.castFrostDiverBolt(targetId),
      applyDeityStatus: (targetId, skillId, flags, x, y) => this.applyDeityStatus(targetId, skillId, flags, x, y),
      stepBehind: (target) => this.stepBehind(target),
      startDeityDash: (effect) => {
        if (this.deityDash) return false;
        this.deityDash = { effect, ageMs: 0 };
        return true;
      },
      freeDeityCast: (skillId) => this.freeDeityCast(skillId),
      raiseBastion: (amount, durationMs) => {
        this.bastion = { remaining: amount, absorbed: this.bastion?.absorbed ?? 0, expiresMs: this.elapsedMs + durationMs };
        this.addOrRefreshBuff('bastion', 1, durationMs);
        this.events.push({ type: 'fx', x: this.playerX, y: this.playerY, radius: 90, fx: 'fx_bastion', durationMs });
      },
      plantYggdrasil: (durationMs) => {
        this.yggdrasil = { x: this.playerX, y: this.playerY, expiresMs: this.elapsedMs + durationMs };
        this.events.push({ type: 'fx', x: this.playerX, y: this.playerY, radius: 110, fx: 'fx_yggdrasil', durationMs });
      },
      applyArcanePull: (target, radius, mark, power) => this.arcanePull(target, radius, mark, power),
      startVending: (effect) => this.startVending(effect),
      // 原作 Vending 把機器運作時間寫入 cdExtra。
      extraSkillCooldownMs: (id) => id === 'vending' ? this.vendingMachines.at(-1)?.skill.durationMs ?? 0 : 0,
      readPlayerPosition: () => ({ x: this.playerX, y: this.playerY }),
      elapsedMs: this.elapsedMs,
      readBuff: (id) => this.buffs.find((buff) => buff.id === id)?.value ?? 0,
      spendBuff: (id) => this.spendBuff(id),
      findEnemyById: (id) => this.findSkillEnemyById(id),
      trackEnemy: (id) => {
        const monster = this.monstersById.get(id);
        return monster ? () => this.toSkillTargetRef(monster) : undefined;
      },
      reserveBoltDamage: (id, amount) => {
        const monster = this.monstersById.get(id);
        if (!monster || monster.dead) return undefined;
        this.incomingBoltDamage.set(monster, (this.incomingBoltDamage.get(monster) ?? 0) + amount);
        return () => this.releaseBoltDamage(monster, amount);
      },
      echoDamageNumber: (series, targetId) => this.events.push({ type: 'damage_number_echo', series, targetId }),
      findNearestEnemy: (maxRange) => this.findNearestEnemy(maxRange),
      findNearestEnemies: (count, maxRange) => this.findNearestEnemies(count, maxRange),
      findEnemiesInRadius: (x, y, radius, order) => this.findEnemiesInRadius(x, y, radius, order),
      findRandomEnemies: (count, maxRange) => this.findRandomEnemies(count, maxRange),
      launchFalcon: (target, timing) => this.launchFalcon(target, timing),

      dealDirectDamage: (params) => this.dealSkillDamage(params),

      spawnProjectile: (projectile) => this.spawnSkillProjectile(projectile),

      spawnZone: (z) => {
        this.zones.push({
          id: this.nextEntityId++,
          skillId: z.skillId,
          owner: 'player',
          kind: z.kind,
          x: z.x,
          y: z.y,
          radius: z.radius,
          ttlMs: z.ttlMs,
          maxTtlMs: z.ttlMs,
          tickMs: z.tickMs,
          tickAccMs: z.tickMs - (z.firstTickMs ?? 0),
          pulseThroughExpiry: z.firstTickMs !== undefined,
          nearestTargetDelayMs: z.nearestTargetDelayMs,
          trapTriggers: z.trapTriggers,
          rawDamagePerTick: z.rawDamagePerTick,
          hitContext: z.hitContext,
          healPerTick: z.healPerTick,
          element: z.element,
          fx: z.fx,
          hitFlags: z.hitFlags,
          orbitAngle: z.orbitAngle,
          orbitRadius: z.orbitRadius,
          orbitSpeed: z.orbitSpeed,
          wallSpin: z.wallSpin,
          sightPulse: z.sightPulse,
          nextSightPulseMs: z.sightPulse ? this.elapsedMs : undefined,
        });
      },

      applyBuff: (id, value, durationMs, stacks) => this.addOrRefreshBuff(id, value, durationMs, stacks),
      healPlayer: (amount) => this.healPlayer(amount),
      grantShield: (amount) => {
        this.shield = Math.max(this.shield, amount);
      },
      emitSkillCast: (skillId, dirX, dirY, isCast) => {
        if (skillId === 'enlarge_weight') this.emitShake(200, 6);
        if (skillId === 'demoralizing_shout' || (skillId === 'crazy_uproar' && this.deityRankFor(skillId) > 0)) {
          this.emitShake(180, 3);
        }
        const castSound = BASIC_ATTACK_CAST_SOUNDS[skillId];
        if (castSound && !ACTIVE_SKILL_SPECS[skillId]?.sound) {
          this.events.push({ type: 'sfx', sound: castSound, volume: 0.45 });
        }
        if (isCast) {
          this.castAnimMs = 260;
          this.castElement = ACTIVE_SKILL_SPECS[skillId]?.element;
        } else {
          this.attackAnimMs = 220;
        }
        this.events.push({
          type: 'skill_cast',
          skillId,
          x: this.playerX,
          y: this.playerY,
          dirX,
          dirY,
          castAction: isCast ? 'cast' : 'attack',
        });
      },
      emitMultiCast: (count) => this.events.push({ type: 'multi_cast', count }),
      emitFx: (x, y, radius, fx, durationMs, target) => this.emitSkillFx(x, y, radius, fx, durationMs, target),
      emitSfx: (sound, volume, limit) => {
        this.events.push({ type: 'sfx', sound, volume, ...(limit !== undefined && { limit }) });
      },
      emitAreaFx: (area, style) => this.events.push({ type: 'boss_area_fx', area, style }),
      scheduleAction: (delayMs, fn) => {
        this.scheduled.push({ delayMs, fn });
      },

      grantZeny: (amount) => {
        this.zeny += amount;
      },
      consumeSelfHp: (amount) => {
        this.hp = Math.max(1, this.hp - amount);
      },
      applySignum: (targetId, value, durationSec, burst) => {
        this.applyMonsterSignum(targetId, value, durationSec, burst);
      },
      applyDetectMark: (targetId, value, durationSec) => {
        this.applyMonsterMark(targetId, value, durationSec, true);
      },
      applyVendMark: (targetId, durationSec) => {
        this.applyMonsterVendMark(targetId, durationSec);
      },
      onSkillCastComplete: (skillId) => {
        runCastHooks(this.buildTalentHookHost(this.getBuffSnapshot()), skillId);
      },
    };
  }

  /** 沿地面逐步移動衝鋒中的角色，結束時在實際可達落點結算。 */
  private advanceDeityDash(dtSec: number): void {
    const dash = this.deityDash!;
    const { effect } = dash;
    const oldProgress = dash.ageMs / effect.durationMs;
    dash.ageMs = Math.min(effect.durationMs, dash.ageMs + dtSec * 1000);
    const progress = dash.ageMs / effect.durationMs;
    const distance = effect.distance * ((1 - oldProgress) ** 2 - (1 - progress) ** 2);
    this.resolvePlayerPosition(this.playerX + effect.dirX * distance, this.playerY + effect.dirY * distance, false);
    this.playerVx = this.playerVy = 0;
    this.moving = progress < 1;
    this.stillTimeSec = 0;
    const position = { x: this.playerX, y: this.playerY };
    effect.onAdvance?.(position);
    if (progress >= 1) {
      this.deityDash = null;
      effect.onLand(position);
    }
  }

  private isInsideYggdrasil(): boolean {
    const tree = this.yggdrasil;
    return !!tree && this.elapsedMs < tree.expiresMs && Math.hypot(this.playerX - tree.x, this.playerY - tree.y) <= 110;
  }

  private updateDeityObjects(): void {
    if (this.bastion && this.bastion.expiresMs <= this.elapsedMs) this.burstBastion();
    this.updateVending();
  }

  /** main @624905：反擊為已吸收傷害的兩倍，最低為最大生命 10%。 */
  private burstBastion(): void {
    const bastion = this.bastion;
    if (!bastion) return;
    this.bastion = null;
    this.buffs = this.buffs.filter((buff) => buff.id !== 'bastion');
    const radius = 90 * this.stats.areaMult;
    const host = this.buildSkillHost(this.getBuffSnapshot());
    host.emitFx(this.playerX, this.playerY, radius, 'fx_bastion_burst', 420);
    this.emitShake(200, 5);
    hitDeityArea(host, {
      x: this.playerX, y: this.playerY, radius, skillId: 'endure',
      rawDamage: Math.max(bastion.absorbed * 2, this.stats.maxHp * 0.1),
      element: 'neutral', hitFlags: { knock: 160 },
    }, 'Bastión (Deity)');
    this.freeDeityCast('demoralizing_shout');
    this.freeDeityCast('provoke');
  }

  private freeDeityCast(skillId: string): void {
    const skill = this.skills.find((slot) => slot.id === skillId) ?? createRuntimeSkillSlot(skillId, false);
    executeActiveSkill(skill, this.buildSkillHost(this.getBuffSnapshot()));
  }

  /** @2983938：以平方緩動靠近落點。完成拉動時附加易傷四秒。 */
  private arcanePull(origin: SkillPoint, radius: number, mark: number, power: number): void {
    const targets = this.findEnemiesInRadius(origin.x, origin.y, radius).filter((target) => !target.isBoss);
    this.events.push({ type: 'fx', x: origin.x, y: origin.y, radius, fx: 'fx_arcane_pull', durationMs: 260 });
    for (let step = 1; step <= 8; step++) {
      const progress = (step / 8) ** 2;
      this.scheduled.push({
        delayMs: step * 260 / 8,
        fn: () => {
          let burning = false;
          for (const target of targets) {
            const monster = this.monsters.find((candidate) => candidate.id === target.id && !candidate.dead);
            if (!monster) continue;
            const dx = target.x - origin.x;
            const dy = target.y - origin.y;
            const distance = Math.hypot(dx, dy) || 1;
            const factor = 1 - Math.max(0, distance - 22) / distance * progress;
            Object.assign(monster, sweepGroundMotion(this.mapBounds, monster, {
              x: origin.x + dx * factor, y: origin.y + dy * factor,
            }, false));
            monster.kx = monster.ky = 0;
            if (step === 8) {
              monster.statuses.stunMs = Math.max(monster.statuses.stunMs, 500);
              burning ||= monster.statuses.burnMs > 0;
              if (mark > 0) {
                monster.statuses.vulnMult = Math.max(monster.statuses.vulnMult, mark);
                monster.statuses.vulnMs = Math.max(monster.statuses.vulnMs, 4000);
                monster.statuses.markedMs = Math.max(monster.statuses.markedMs, 4000);
              }
            }
          }
          if (burning && queryTalentExt(this.derived, 'elemConverge') > 0) this.burstElementalConvergence(origin, power);
        },
      });
    }
  }

  /** soul @2984595：拉動完成時的火焰爆發。 */
  private burstElementalConvergence(center: SkillPoint, power: number): void {
    const radius = 180 * this.stats.areaMult;
    this.events.push(
      { type: 'boss_area_fx', area: { kind: 'circle', ...center, radius }, style: 'blaze' },
      { type: 'sfx', sound: 'ef_firehit', volume: skillCastVolume('ef_firehit', 0.45), limit: 3 },
    );
    this.emitShake(180, 5);
    const host = this.buildSkillHost(this.getBuffSnapshot());
    hitDeityArea(host, {
      ...center, radius, rawDamage: 45 * power, skillId: 'arcane_shot',
      element: ACTIVE_SKILL_SPECS['arcane_shot']!.element,
      hitFlags: { burn: 1.5, burnTime: 10, knock: 120 },
    }, 'Convergencia elemental');
  }

  private startVending(skill: Vending): void {
    const activeMs = this.elapsedMs + VENDING_LANDING_MS;
    this.vendingMachines.push({
      id: this.nextEntityId++, startedMs: this.elapsedMs,
      skill, activeMs, expiresMs: this.elapsedMs + skill.durationMs,
      targets: new Set(), refreshTargetsMs: activeMs, nextBossShotMs: activeMs, nextMeleeShotMs: activeMs,
    });
    this.events.push({ type: 'fx', x: skill.x, y: skill.y, radius: skill.lureRadius,
      fx: 'fx_vending_clientele', durationMs: skill.durationMs });
  }

  /** @3017728、QG @2601502：引誘範圍與爆炸範圍各自計算。 */
  private updateVending(): void {
    if (!this.vendingMachines.length) return;
    this.vendingMachines = this.vendingMachines.filter((machine) => this.advanceVending(machine));
  }

  private advanceVending(vending: ActiveVending): boolean {
    const { skill } = vending;
    if (this.elapsedMs >= vending.expiresMs) {
      if (this.vending === vending) this.vending = null;
      const host = this.buildSkillHost(this.getBuffSnapshot());
      host.emitFx(skill.x, skill.y, skill.blastRadius, 'fx_vending_blast', 450);
      this.events.push(
        { type: 'boss_area_fx', area: { kind: 'circle', x: skill.x, y: skill.y, radius: skill.blastRadius }, style: 'gold_dash' },
        { type: 'sfx', sound: 'ef_magnumbreak', volume: 0.5, limit: 2 },
        { type: 'sfx', sound: 'ef_coin2', volume: 0.6, limit: 2 },
      );
      this.emitShake(180, 5);
      for (const enemy of host.findEnemiesInRadius(skill.x, skill.y, skill.blastRadius)) {
        const distance = Math.hypot(enemy.x - skill.x, enemy.y - skill.y) / skill.blastRadius;
        const falloff = Math.max(0, Math.min(1, (distance - 0.33) / 0.67));
        host.dealDirectDamage({
          targetId: enemy.id, skillId: 'vending', isBasic: false, element: 'neutral',
          rawDamage: skill.damage * (1 - 0.5 * falloff), hitFlags: { ...skill.hitFlags, knock: 260 },
          fromX: skill.x, fromY: skill.y,
        });
      }
      return false;
    }
    if (this.elapsedMs < vending.activeMs) return true;
    if (this.elapsedMs >= vending.refreshTargetsMs) {
      if (vending.refreshTargetsMs === vending.activeMs) {
        this.vending = vending;
        this.events.push({ type: 'fx', x: skill.x, y: skill.y, radius: 70, fx: 'fx_vending_land', strKey: 'fx_vending_land' });
        this.emitShake(120, 3);
      }
      vending.refreshTargetsMs = this.elapsedMs + 250;
      this.refreshVendingTargets(vending);
    }
    if (this.elapsedMs >= vending.nextBossShotMs) {
      vending.nextBossShotMs = this.elapsedMs + 500;
      this.fireVendingCapsules(vending, true);
    }
    return true;
  }

  private refreshVendingTargets({ skill, targets }: ActiveVending): void {
    for (const id of targets) {
      if (!this.monsters.some((monster) => monster.id === id && !monster.dead)) targets.delete(id);
    }
    const vacancies = skill.targetCount - targets.size;
    if (vacancies <= 0) return;
    const recruits = this.findEnemiesInRadius(skill.x, skill.y, skill.lureRadius)
      .filter((enemy) => !enemy.isBoss && !targets.has(enemy.id))
      .sort((a, b) => compareTargetPriority(a, b)
        || Math.hypot(a.x - skill.x, a.y - skill.y) - Math.hypot(b.x - skill.x, b.y - skill.y))
      .slice(0, vacancies);
    for (const enemy of recruits) targets.add(enemy.id);
  }

  private vendingMeleeHit(): void {
    const vending = this.vending;
    if (!vending || this.elapsedMs < vending.nextMeleeShotMs) return;
    vending.nextMeleeShotMs = this.elapsedMs + 350;
    this.fireVendingCapsules(vending, false);
  }

  private fireVendingCapsules(vending: ActiveVending, isBoss: boolean): void {
    const { skill } = vending;
    const fire = (): void => {
      const candidates = this.findEnemiesInRadius(skill.x, skill.y, isBoss ? skill.lureRadius : 220)
        .filter((enemy) => !isBoss || enemy.isBoss);
      const [target] = pickRandomTargets(candidates, 1, this.rng);
      if (!target) return;
      const angle = Math.atan2(target.y - skill.y, target.x - skill.x) + (isBoss ? 0 : (this.rng() - 0.5) * 0.6);
      const distance = Math.hypot(target.x - skill.x, target.y - skill.y);
      const reach = isBoss ? distance : Math.max(distance, 90 + 50 * this.rng());
      const x = skill.x + Math.cos(angle) * reach;
      const y = skill.y + Math.sin(angle) * reach;
      this.events.push(
        { type: 'fx', x, y, radius: 55, fx: 'fx_vending_capsule', durationMs: 720 },
        { type: 'sfx', sound: 'ef_coin', volume: 0.3, limit: 3 },
      );
      this.scheduled.push({
        delayMs: 720,
        fn: () => {
          const host = this.buildSkillHost(this.getBuffSnapshot());
          this.events.push(
            { type: 'fx', x, y, radius: 55, fx: 'fx_vending_capsule_impact', strKey: 'fx_vending_capsule_impact' },
            { type: 'sfx', sound: 'ef_hit2', volume: skillHitVolume('ef_hit2'), limit: 3 },
          );
          for (const enemy of host.findEnemiesInRadius(x, y, 55)) {
            if (skill.marked) host.applyVendMark?.(enemy.id, 10);
            host.dealDirectDamage({
              targetId: enemy.id, skillId: 'vending', part: 'Cápsula', isBasic: false, element: 'neutral',
              rawDamage: skill.damage * 0.3 * (skill.marked ? 1.5 : 1) * (enemy.isBoss ? 0.25 : 1),
              hitFlags: { knock: 120 }, fromX: x, fromY: y,
            });
          }
        },
      });
    };
    fire();
    if (skill.doubleChance > 0 && this.rng() < skill.doubleChance) this.scheduled.push({ delayMs: 200, fn: fire });
  }

  private applyDeityStatus(targetId: number, skillId: string, flags: SkillHitFlags, x: number, y: number): void {
    const target = this.monsters.find((monster) => monster.id === targetId && !monster.dead);
    if (!target) return;
    const boss = target.tier !== MonsterTier.Normal;
    if (flags.slow && flags.slowTime) {
      this.applyMonsterSlow(targetId, flags.slow, flags.slowTime * (boss ? 0.5 : 1));
    }
    if (flags.poisonDps) {
      const dps = flags.poisonDps * (1 + this.stats.poisonDmg + this.stats.dotDmg) * this.derived.poisonIntX;
      this.applyMonsterPoison(targetId, dps, 3 + this.stats.poisonTime, skillId);
    }
    if (boss) return;
    if (flags.blind) {
      target.statuses.blindMs = Math.max(target.statuses.blindMs, flags.blind * 1000);
      target.statuses.blindAngle = this.rng() * Math.PI * 2;
    }
    if (flags.stun) this.applyMonsterStun(targetId, flags.stun);
    if (flags.knock) {
      const dx = target.x - x;
      const dy = target.y - y;
      const distance = Math.hypot(dx, dy) || 1;
      target.kx += dx / distance * flags.knock;
      target.ky += dy / distance * flags.knock;
    }
  }

  private stepBehind(target: SkillTargetRef): { x: number; y: number } {
    const angle = Math.atan2(target.y - this.playerY, target.x - this.playerX);
    const behindX = target.x + Math.cos(angle) * 34;
    const behindY = target.y + Math.sin(angle) * 34;
    // 原作 shadowstep `e.walk.nearestWalkable`：背後受阻時搜尋最近可行走點，而非留在原地。
    const dest = this.mapBounds.isWalkable
      ? nearestWalkablePoint(this.mapBounds.isWalkable, this.mapBounds.width, this.mapBounds.height, behindX, behindY)
      : { x: behindX, y: behindY };
    this.playerX = Math.max(24, Math.min(this.mapBounds.width - 24, dest.x));
    this.playerY = Math.max(24, Math.min(this.mapBounds.height - 24, dest.y));
    this.playerVx = this.playerVy = 0;
    return { x: this.playerX, y: this.playerY };
  }

  /** main @620358、@624584：非首領在 0.3 秒內以 cubic ease-out 靠近玩家。 */
  private chainProvoked(radius: number, durationMs: number): void {
    const x = this.playerX;
    const y = this.playerY;
    const targets = this.findEnemiesInRadius(x, y, radius);
    for (const target of targets) {
      this.provokedUntil.set(target.id, this.elapsedMs + durationMs);
      if (target.isBoss) continue;
      const angle = Math.atan2(target.y - y, target.x - x);
      const distance = 34 + this.rng() * 26;
      const endX = x + Math.cos(angle) * distance;
      const endY = y + Math.sin(angle) * distance;
      for (let step = 1; step <= 15; step++) {
        this.scheduled.push({
          delayMs: step * 20,
          fn: () => {
            const monster = this.monsters.find((candidate) => candidate.id === target.id && !candidate.dead);
            if (!monster) return;
            const progress = 1 - (1 - step / 15) ** 3;
            Object.assign(monster, sweepGroundMotion(this.mapBounds, monster, {
              x: target.x + (endX - target.x) * progress, y: target.y + (endY - target.y) * progress,
            }, false));
            monster.kx = monster.ky = 0;
            monster.statuses.stunMs = Math.max(monster.statuses.stunMs, 100);
          },
        });
      }
    }
    if (targets.some((target) => !target.isBoss)) this.emitShake(120, 2);
  }

  /** main @623177：對 Frost Diver 已凍結的首個目標施放 Cold Bolt。 */
  private castFrostDiverBolt(targetId: number): void {
    const monster = this.monsters.find((target) =>
      target.id === targetId && !target.dead && target.statuses.freezeMs > 0,
    );
    if (!monster) return;
    const coldBolt = this.skills.find((slot) => slot.id === 'coldbolt') ?? createRuntimeSkillSlot('coldbolt', false);
    const host = this.buildSkillHost(this.getBuffSnapshot());
    executeActiveSkill(coldBolt, host, undefined, this.toSkillTargetRef(monster));
  }

  private toSkillTargetRef(m: RuntimeMonster): SkillTargetRef {
    return {
      id: m.id,
      defId: m.defId,
      x: m.x,
      y: m.y,
      radius: m.radius,
      hp: m.hp,
      maxHp: m.maxHp,
      incomingBoltDamage: this.incomingBoltDamage.get(m),
      isBoss: m.tier !== MonsterTier.Normal,
      isElite: m.elite,
      dead: m.dead,
    };
  }

  /** 提供天賦反應的怪物狀態，以及連鎖選取所需的優先層級。 */
  private toHitHookTarget(m: RuntimeMonster): HitHookTarget {
    return {
      id: m.id,
      x: m.x,
      y: m.y,
      hp: m.hp,
      maxHp: m.maxHp,
      isBoss: m.tier !== MonsterTier.Normal,
      isElite: m.elite,
      dead: m.dead,
      statuses: m.statuses,
    };
  }

  /** 只有習得天賦的獵人可顯示獵鷹。記錄起飛瞬間，繪圖端再追蹤移動中的目標。 */
  private launchFalcon(target: Pick<SkillTargetRef, 'id' | 'x' | 'y'>, timing: FalconTiming): void {
    if (!hasHunterFalcon(this.config.character)) return;
    this.events.push({
      type: 'falcon_flight', ...timing, elapsedMs: this.elapsedMs, targetId: target.id,
      from: { x: this.playerX, y: this.playerY }, target: { x: target.x, y: target.y },
    });
  }

  /** 讓天賦反應共用戰鬥傷害、增益與音效事件。 */
  private buildTalentHookHost(buffs: ActiveBuffSnapshot): TalentHookActionHost {
    return {
      nowSec: this.elapsedMs / 1000,
      playerX: this.playerX,
      playerY: this.playerY,
      playerHp: this.hp,
      playerMaxHp: this.stats.maxHp,
      playerMoving: this.moving,
      stats: this.stats,
      derived: this.derived,
      deityRank: (skillId) => this.deityRankFor(skillId),
      launchFalcon: (target, timing) => this.launchFalcon(target, timing),
      buffs,
      hookState: this.hookState,
      rng: this.rng,
      findEnemiesInRadius: (x, y, radius) =>
        this.monsters
          .filter((m) => this.canTargetMonster(m) && Math.hypot(m.x - x, m.y - y) <= radius + m.radius)
          .map((m) => this.toHitHookTarget(m)),
      dealFlatDamage: (p) => {
        const target = this.monsters.find((m) => m.id === p.targetId && !m.dead);
        if (!target) return;
        if (p.finalDamage) {
          this.applyRawDamageToMonster(target, Math.max(1, Math.round(p.amount)), false, p.skillId, p.element,
            undefined, p.part);
          return;
        }
        if (p.skillId === 'hindsight' && p.element) {
          const cast = HINDSIGHT_BOLT_AUDIO[p.element]?.cast;
          if (cast) this.events.push(
            { type: 'fx', x: target.x, y: target.y, radius: 42, fx: `fx_hindsight_${p.element}`, durationMs: 400 },
            { type: 'sfx', sound: cast, volume: skillCastVolume(cast, 0.3), limit: 3 },
          );
        }
        this.damageMonsterWithPipeline({
          monster: target,
          rawDamage: p.amount,
          skillId: p.skillId,
          part: p.part === 'Oratio' ? p.part : undefined,
          // 碎冰沿用既有命中鉤子，傷害紀錄使用原作的分項。
          damagePart: p.part === 'Estallido helado' ? p.part : undefined,
          autoCast: p.skillId === 'hindsight' || p.part === 'Halcón libre',
          isBasic: false,
          element: p.element ?? 'neutral',
          fromX: p.fromX ?? this.playerX,
          fromY: p.fromY ?? this.playerY,
        });
      },
      applyBurn: (targetId, total, secs, skillId) => this.applyMonsterBurn(targetId, total, secs, skillId),
      applyPoison: (targetId, dps, secs, skillId) => this.applyMonsterPoison(targetId, dps, secs, skillId),
      applySlow: (targetId, factor, secs) => this.applyMonsterSlow(targetId, factor, secs),
      applyStun: (targetId, secs) => this.applyMonsterStun(targetId, secs),
      applyMark: (targetId, value, secs, isDetecting) => this.applyMonsterMark(targetId, value, secs, isDetecting),
      applySignum: (targetId, value, secs, burst) => this.applyMonsterSignum(targetId, value, secs, burst),
      addBuff: (id, value, durationMs, stacks) => this.addOrRefreshBuff(id, value, durationMs, stacks),
      spendBuff: (id) => this.spendBuff(id),
      healPlayer: (amount) => this.healPlayer(amount),
      spawnFieldZone: (x, y, radius, durationMs, tickMs, rawDmg, skillId) =>
        this.spawnFieldZone(x, y, radius, durationMs, tickMs, rawDmg, skillId),
      reduceSkillCooldown: (skillId, factorOrMaxSec, isMaxSec) =>
        this.reduceSkillCooldown(skillId, factorOrMaxSec, isMaxSec),
      triggerFreeSkillCast: (skillId, damageMult) => this.triggerFreeSkillCast(skillId, damageMult),
      scheduleAction: (delayMs, fn) => {
        this.scheduled.push({ delayMs, fn });
      },
      emitSfx: (sound, volume, limit) => {
        this.events.push({ type: 'sfx', sound, volume, ...(limit !== undefined && { limit }) });
      },
      emitFx: (x, y, radius, fx, durationMs) => {
        this.events.push({ type: 'fx', x, y, radius, fx, durationMs });
        // 原作 vQ 的碎冰震動間隔為 120 毫秒。
        if (fx === 'fx_ice_burst' && this.elapsedMs - this.lastIceBurstShakeMs >= 120) {
          this.lastIceBurstShakeMs = this.elapsedMs;
          this.emitShake(150, 3);
        }
      },
    };
  }

  private spendBuff(id: string): boolean {
    const buff = this.buffs.find((b) => b.id === id);
    if (!buff) return false;
    if (buff.stacks > 1) {
      buff.stacks -= 1;
      return true;
    }
    this.buffs = this.buffs.filter((b) => b !== buff);
    return true;
  }

  private applyMonsterBurn(targetId: number, total: number, secs: number, skillId: string): void {
    const m = this.monsters.find((mon) => mon.id === targetId && !mon.dead);
    if (!m) return;
    const ramp = getBurnRampMultiplier(this.hookState, this.elapsedMs / 1000);
    const scaled = total * ramp;
    m.statuses.burnMs = Math.max(m.statuses.burnMs, secs * 1000);
    m.statuses.burnDps = scaled / Math.max(0.001, secs);
    m.statuses.burnSrc = skillId;
  }

  private applyMonsterPoison(targetId: number, dps: number, secs: number, skillId: string): void {
    const m = this.monsters.find((mon) => mon.id === targetId && !mon.dead);
    if (!m) return;
    accumulatePoison(m.statuses, skillId, dps, secs * 1000);
  }

  private applyMonsterSlow(targetId: number, factor: number, secs: number): void {
    const m = this.monsters.find((mon) => mon.id === targetId && !mon.dead);
    if (!m) return;
    m.statuses.slowMs = Math.max(m.statuses.slowMs, secs * 1000);
    m.statuses.slowFactor = Math.max(m.statuses.slowFactor, factor);
  }

  private applyMonsterStun(targetId: number, secs: number): void {
    const m = this.monsters.find((mon) => mon.id === targetId && !mon.dead);
    if (!m) return;
    m.statuses.stunMs = Math.max(m.statuses.stunMs, secs * 1000);
  }

  private applyMonsterMark(targetId: number, value: number, secs: number, isDetecting?: boolean): void {
    const m = this.monsters.find((mon) => mon.id === targetId && !mon.dead);
    if (!m) return;
    if (isDetecting) {
      m.statuses.detectMarkMs = Math.max(m.statuses.detectMarkMs, secs * 1000);
      m.statuses.detectMarkValue = value;
    } else {
      m.statuses.preyMs = Math.max(m.statuses.preyMs, secs * 1000);
    }
  }

  private applyMonsterSignum(targetId: number, value: number, secs: number, burst: number): void {
    const m = this.monsters.find((mon) => mon.id === targetId && !mon.dead);
    if (!m) return;
    m.statuses.signumMs = Math.max(m.statuses.signumMs, secs * 1000);
    m.statuses.signumValue = value;
    m.statuses.signumBurst = burst;
  }

  private applyMonsterVendMark(targetId: number, secs: number): void {
    const m = this.monsters.find((mon) => mon.id === targetId && !mon.dead);
    if (!m) return;
    m.statuses.vendMarkMs = Math.max(m.statuses.vendMarkMs, secs * 1000);
  }

  private spawnFieldZone(
    x: number,
    y: number,
    radius: number,
    durationMs: number,
    tickMs: number,
    rawDmg: number,
    skillId: string,
  ): void {
    this.zones.push({
      id: this.nextEntityId++,
      skillId,
      owner: 'player',
      kind: 'ground',
      x,
      y,
      radius,
      ttlMs: durationMs,
      maxTtlMs: durationMs,
      tickMs,
      tickAccMs: tickMs,
      rawDamagePerTick: rawDmg,
      element: 'neutral',
      fx: 'fx_field',
    });
  }

  private reduceSkillCooldown(skillId: string, factorOrMaxSec: number, isMaxSec: boolean): void {
    const slot = this.skills.find((s) => s.id === skillId);
    if (!slot) return;
    if (isMaxSec) slot.cooldownMs = Math.min(slot.cooldownMs, factorOrMaxSec * 1000);
    else slot.cooldownMs = Math.max(0, slot.cooldownMs * factorOrMaxSec);
  }

  private triggerFreeSkillCast(skillId: string, _damageMult: number): void {
    const slot = this.skills.find((s) => s.id === skillId);
    if (!slot) return;
    slot.cooldownMs = 0;
  }

  /** 同步場上順序與識別碼索引。連續命中可以直接查找仍在場的目標。 */
  private addMonster(monster: RuntimeMonster): void {
    this.monsters.push(monster);
    this.monstersById.set(monster.id, monster);
  }

  /** 移除死亡目標並保持存活怪物順序，避免改變下一次命中的亂數順序。 */
  private removeDeadMonsters(): void {
    let kept = 0;
    for (const monster of this.monsters) {
      if (monster.dead) {
        // 待發射的元素箭保留原目標最後的位置，供下一步尋找備援。
        if (this.skillAtomsRules) for (const item of this.scheduled) {
          if ('atom' in item && item.atom.kind === 'launch' && item.atom.target.id === monster.id) {
            item.atom.target = this.toSkillTargetRef(monster);
          }
        }
        this.monstersById.delete(monster.id);
      } else this.monsters[kept++] = monster;
    }
    this.monsters.length = kept;
  }

  /** 只取一個目標時不排序。相同優先級與距離沿用場上順序。 */
  private findNearestEnemy(maxRange: number): SkillTargetRef | null {
    const rangeSq = maxRange ** 2;
    let best: RuntimeMonster | undefined;
    let bestDistanceSq = rangeSq;
    for (const monster of this.monsters) {
      const distanceSq = (monster.x - this.playerX) ** 2 + (monster.y - this.playerY) ** 2;
      if (distanceSq > rangeSq || !this.canTargetMonster(monster)) continue;
      if (best && (compareTargetPriority(monster, best) || distanceSq - bestDistanceSq) >= 0) continue;
      best = monster;
      bestDistanceSq = distanceSq;
    }
    return best ? this.toSkillTargetRef(best) : null;
  }

  /** 先檢查玩家射程，同層沿用中心距離與場上順序。 */
  private findNearestEnemies(count: number, maxRange: number): SkillTargetRef[] {
    const candidates = this.findSkillCandidates(maxRange);
    candidates.sort((a, b) => compareTargetPriority(a.monster, b.monster) || a.distanceSq - b.distanceSq);
    return candidates.slice(0, count).map(({ monster }) => this.toSkillTargetRef(monster));
  }

  /** 傳回以角色為原點的有效目標。射程以怪物中心判定。 */
  private findSkillCandidates(maxRange: number): Array<{ monster: RuntimeMonster; distanceSq: number }> {
    const rangeSq = maxRange ** 2;
    const candidates: Array<{ monster: RuntimeMonster; distanceSq: number }> = [];
    for (const monster of this.monsters) {
      if (!this.canTargetMonster(monster)) continue;
      const distanceSq = (monster.x - this.playerX) ** 2 + (monster.y - this.playerY) ** 2;
      if (distanceSq <= rangeSq) candidates.push({ monster, distanceSq });
    }
    return candidates;
  }

  /** 搜尋相交的怪物。純範圍傷害保持場上順序。 */
  private findEnemiesInRadius(x: number, y: number, radius: number, order?: 'priority'): SkillTargetRef[] {
    const out: SkillTargetRef[] = [];
    for (const m of this.monsters) {
      const reach = radius + m.radius;
      const dx = m.x - x;
      const dy = m.y - y;
      if (dx * dx + dy * dy <= reach * reach && this.canTargetMonster(m)) {
        out.push(this.toSkillTargetRef(m));
      }
    }
    return order === 'priority' ? out.sort(compareTargetPriority) : out;
  }

  /** 在射程內以優先層級分配各次鎖定。同層隨機且不重複。 */
  private findRandomEnemies(count: number, maxRange: number): SkillTargetRef[] {
    const pool = this.findSkillCandidates(maxRange).map(({ monster }) => monster);
    return pickRandomTargets(pool, count, this.rng).map((monster) => this.toSkillTargetRef(monster));
  }

  /** 排除死亡、離場暫避及進入不可受擊階段的首領。 */
  private canTargetMonster(monster: RuntimeMonster): boolean {
    return !monster.dead && !this.bossAttacks.isHidden(monster, this.elapsedMs);
  }

  private spawnEncounterMinion(defId: string, point: { readonly x: number; readonly y: number }, quiet = false) {
    if (this.endless) return;
    return this.spawnMonsterMinion(defId, point.x, point.y, 1, quiet);
  }

  private spawnMonsterMinion(defId: string, x: number, y: number, hpMult: number, quiet = false): RuntimeMonster | undefined {
    const script = this.waveState.script;
    const monster = createRuntimeMonster({
      id: this.nextEntityId++,
      defId,
      x,
      y,
      elapsedSec: this.elapsedMs / 1000,
      difficulty: this.difficulty,
      stageTier: script.stageTier,
      gemExpMult: script.stageId === 'pyramid' ? script.gemExpMult : 1,
      script,
      elite: false,
    });
    if (!monster) return;
    monster.hp *= hpMult;
    monster.maxHp *= hpMult;
    this.addMonster(monster);
    if (!quiet) this.events.push({
      type: 'monster_spawn',
      monsterId: monster.id,
      defId: monster.defId,
      tier: monster.tier,
      elite: monster.elite,
      x: monster.x,
      y: monster.y,
    });
    return monster;
  }

  /** 查詢仍登記在場的召喚物。已銷毀的 ID 不會重用。 */
  private readonly findBossMinion = (id: number): RuntimeMonster | undefined => this.monstersById.get(id);

  /** 計數場上活著的一般怪物，或指定首領召喚的活怪。 */
  private readonly countBossMinions = (owner?: RuntimeMonster): number => {
    let count = 0;
    for (const unit of this.monsters) {
      if (!unit.dead && (owner ? unit.summonerId === owner.id : unit.tier === MonsterTier.Normal)) count++;
    }
    return count;
  };

  /** 生成頭目召喚物。一般關卡的 MVP 召喚物可留在清場後的戰鬥。 */
  private spawnBossMinion(defId: string, x: number, y: number, sourceTier: MonsterTier, summonerId?: number): boolean {
    const tower = this.endless;
    if (!tower) {
      const minion = this.spawnMonsterMinion(defId, x, y, 1);
      if (minion) {
        minion.summonerId = summonerId;
        if (sourceTier === MonsterTier.Mvp) minion.mvpSummon = true;
      }
      return true;
    }
    if (tower.state !== 'fight') return false;
    const alive = this.monsters.filter((monster) => !monster.dead).length;
    if (alive >= tower.spec.maximumAlive) return false;
    this.spawnEndlessMonster(tower, defId, 'mob', tower.spec.targetMonsterHp, tower.spec.targetMonsterDamage, 1, x, y);
    return true;
  }

  /** 卵孵化與自爆引信（對齊 main `Co.hatch`/`Co.blowUp`）。 */
  private updateMonsterBehaviors(): void {
    const elapsedSec = this.elapsedMs / 1000;
    for (const m of [...this.monsters]) {
      if (m.dead) continue;
      const ageSec = elapsedSec - m.bornAtSec;

      // 卵孵化
      const hatch = evaluateMonsterHatch({
        defId: m.defId,
        ageSec,
        waveTimeSec: elapsedSec,
        mobHpMult: 1,
      });
      if (hatch.shouldHatch && hatch.spawnId) {
        this.spawnMonsterMinion(hatch.spawnId, m.x, m.y, hatch.hpMult ?? 1);
        m.dead = true;
        m.hp = 0;
        continue;
      }

      // 引信自爆
      const fuse = evaluateMonsterFuse({
        defId: m.defId,
        ageSec,
        monsterRadius: m.radius,
        monsterDamage: m.damage,
        distToPlayer: Math.hypot(this.playerX - m.x, this.playerY - m.y),
        playerDead: this.dead,
      });
      if (fuse.detonated) {
        // 爆發特效表示引信已觸發。玩家閃避時也要顯示爆發位置。
        this.events.push({
          type: 'boss_area_fx',
          style: fuse.isInk ? 'ink_burst' : 'wave',
          terrainOverlay: true,
          area: { kind: 'ring', x: m.x, y: m.y, radius: fuse.blastRadius, innerRadius: fuse.blastRadius * 0.7 },
        });
        this.events.push({
          type: 'sfx', sound: fuse.isInk ? MONSTER_FUSE_SOUNDS.ink : MONSTER_FUSE_SOUNDS.water,
          volume: 0.45, limit: 3,
        });
        if (fuse.hitsPlayer) {
          this.hurtPlayer(fuse.damage, m, false, undefined, { kind: 'explosion' });
        }
        m.dead = true;
        m.hp = 0;
        continue;
      }
    }
  }

  /** 結算一次玩家傷害與命中效果。部分近戰技能延後呈現命中。 */
  /**
   * 套用 0 傷害技能的命中效果：只播放命中音效並套用凍結、標記等狀態。
   * 不產生傷害事件、不計入傷害統計，也不消耗暴擊相關亂數（新版規則由 `zeroDamageSkillRules` 控制）。
   */
  private applyZeroDamageHit(
    monster: RuntimeMonster,
    params: { readonly skillId: string; readonly element: string; readonly part?: string; readonly feedbackDelayMs?: number;
      readonly skillAtom?: true; readonly hitFlags?: SkillHitFlags; readonly fromX: number; readonly fromY: number },
  ): void {
    const soundOverride = params.hitFlags?.['sound'] ?? ACTIVE_SKILL_SPECS[params.skillId]?.hit?.['sound'];
    const hitSound = battleSkillHitSound(params.skillId, Math.floor(this.elapsedMs) + monster.id,
      typeof soundOverride === 'string' ? soundOverride : undefined, params.element, params.part);
    if (hitSound) {
      const event = { type: 'sfx' as const, ...hitSound };
      if (params.skillAtom && params.feedbackDelayMs && params.feedbackDelayMs > 0) {
        this.atomHost.schedule(params.feedbackDelayMs, { kind: 'playSound', event });
      } else {
        this.emitHitFeedback(() => this.events.push(event), params.feedbackDelayMs);
      }
    }
    if (monster.dead) return;
    const lowHp = isPlayerLowHp(this.hp, this.stats.maxHp, this.derived.berserk);
    const { knockForce } = applyHitStatuses({
      statuses: monster.statuses,
      hitDamage: 0,
      crit: false,
      skillId: params.skillId,
      hitFlags: params.hitFlags,
      stats: this.stats,
      derived: this.derived,
      lowHp,
      monsterIsBoss: monster.tier !== MonsterTier.Normal,
      burnRampMult: getBurnRampMultiplier(this.hookState, this.elapsedMs / 1000),
      rng: this.rng,
    });
    if (knockForce > 0 && monster.tier === MonsterTier.Normal) {
      const dx = monster.x - params.fromX;
      const dy = monster.y - params.fromY;
      const len = Math.hypot(dx, dy) || 1;
      monster.kx += (dx / len) * knockForce;
      monster.ky += (dy / len) * knockForce;
    }
  }

  /** 結算技能命中，並在擊殺後更新會影響後續施放的觸發狀態。 */
  private damageMonsterWithPipeline(params: {
    readonly monster: RuntimeMonster;
    readonly rawDamage: number;
    readonly skillId: string;
    readonly part?: string;
    /** 傷害事件與統計的分項，命中鉤子仍使用 part。 */
    readonly damagePart?: string;
    readonly numberSeries?: DamageNumberSeries;
    readonly feedbackDelayMs?: number;
    readonly skillAtom?: true;
    readonly hitContext?: SkillHitContext;
    readonly autoCast?: boolean;
    readonly isBasic: boolean;
    readonly element: string;
    readonly hitFlags?: SkillHitFlags;
    readonly fromX: number;
    readonly fromY: number;
  }): void {
    const { monster } = params;
    if (!this.canTargetMonster(monster)) return;
    // 原作 dmg 0 的技能（`Ye("frost_diver"…, dmg:F(0))`）只套用命中狀態，不造成傷害。
    const zeroDamageHit = this.zeroDamageSkillRules &&
      (params.rawDamage <= 0 || ZERO_DAMAGE_SKILL_IDS.has(params.skillId));
    if (zeroDamageHit) {
      this.applyZeroDamageHit(monster, params);
      return;
    }
    const extraEcho = params.hitContext?.extraEcho === true;
    const suppressProcs = extraEcho || params.hitContext?.suppressEquipmentProcs === true || (this.overflowRules && params.autoCast === true);
    const guardReduction = this.bossAttacks.guardReduction(monster, this.elapsedMs);

    const buffs = this.getBuffSnapshot();
    const lowHp = isPlayerLowHp(this.hp, this.stats.maxHp, this.derived.berserk);
    const talentDamageMult = evaluateDamageMultHooks({
      skillId: params.skillId,
      part: params.part,
      isBasic: params.isBasic,
      element: params.element,
      nowSec: this.elapsedMs / 1000,
      derived: this.derived,
      buffs,
      hookState: this.hookState,
      monsterId: monster.id,
      monsterHp: monster.hp,
      monsterMaxHp: monster.maxHp,
      monsterIsBoss: monster.tier !== MonsterTier.Normal,
      monsterIsElite: monster.elite,
      monsterStatuses: monster.statuses,
      consumeFervor: suppressProcs ? undefined : () => this.spendBuff('fervor'),
    });
    const zenyRank = monster.statuses.zenyMarkMs > 0 ? this.deityRankFor('zeny_rain') : 0;
    const skillZenyBonus = params.hitFlags?.['zenyBonus'];
    const zenyBonus = zenyRank > 0 && (params.skillId === 'mammonite' || params.hitFlags?.['zenyVuln'])
      ? 0.65 + 0.01 * (zenyRank - 1) + (typeof skillZenyBonus === 'number' ? skillZenyBonus : 0) : 0;
    const statusMods = this.getPlayerStatusModifiers();
    if (statusMods && statusMods.hitMult < 1 && this.rng() >= statusMods.hitMult) {
      return;
    }
    const endow = this.secondJobSkillRules && params.isBasic && !params.part && !suppressProcs
      ? this.buffs.find(({ id }) => id === SECOND_JOB_SKILLS.endowQuake.skill.id) : undefined;
    const rawDamage = params.rawDamage * (endow ? 1 + endow.value : 1);
    const effectiveRawDamage = statusMods ? rawDamage * statusMods.atkMult : rawDamage;
    const effectiveStats =
      statusMods && statusMods.lukOverride !== null
        ? {
            ...this.stats,
            luk: statusMods.lukOverride,
            critChance: Math.max(
              0,
              this.stats.critChance - LUK_CRIT_PER_POINT * Math.max(0, this.stats.luk - statusMods.lukOverride),
            ),
            doubleChance: Math.max(
              0,
              this.stats.doubleChance - LUK_DOUBLE_PER_POINT * Math.max(0, this.stats.luk - statusMods.lukOverride),
            ),
          }
        : this.stats;

    const element = endow ? SkillTag.Earth : params.element;
    const result = computeSkillDamage({
      rawDamage: effectiveRawDamage,
      overflowRules: this.overflowRules,
      attackMultiplier: params.hitContext?.attackMultiplier,
      skillId: params.skillId,
      isBasic: params.isBasic,
      element,
      hitFlags: params.hitFlags,
      stats: effectiveStats,
      derived: this.derived,
      buffs,
      talentDamageMult: talentDamageMult * (1 + zenyBonus) * (1 - guardReduction),
      playerJobId: this.config.character.job,
      lowHp,
      playerStill: this.stillTimeSec > STILL_THRESHOLD_SEC,
      comboDmgMult: comboDamageMultiplier(this.combo.count),
      easyMode: this.difficulty.easy === 1,
      monsterDefId: monster.defId,
      monsterUndead: monster.def.undead,
      monsterIsBoss: monster.tier !== MonsterTier.Normal,
      monsterIsElite: monster.elite,
      monsterStatuses: monster.statuses,
      expandedContent: this.expandedContent,
      expandedCardAttackModifiers: this.loadout.expandedAttackModifiers,
      deityCombatRules: this.deityCombatRules,
      rng: this.rng,
    });

    if (result.amount <= 0) return;
    const hindsightCast = params.skillId === 'hindsight' ? HINDSIGHT_BOLT_AUDIO[params.element]?.cast : undefined;
    if (hindsightCast) this.events.push({ type: 'sfx', sound: hindsightCast, volume: skillCastVolume(hindsightCast, 0.3), limit: 3 });
    const soundOverride = params.hitFlags?.['sound'] ?? ACTIVE_SKILL_SPECS[params.skillId]?.hit?.['sound'];
    const hitSound = battleSkillHitSound(params.skillId, Math.floor(this.elapsedMs) + monster.id,
      typeof soundOverride === 'string' ? soundOverride : undefined, params.element, params.part);
    if (params.skillId === 'soul_strike') {
      this.events.push({ type: 'fx', x: monster.x, y: monster.y, radius: 30, fx: 'fx_soul_strike_hit' });
    }
    const hitSoundEvent = hitSound && { type: 'sfx' as const, ...hitSound };
    if (hitSoundEvent) {
      this.emitSkillHitSound(hitSoundEvent, params.skillId, params.feedbackDelayMs, params.skillAtom);
    }
    if (guardReduction > 0) this.bossAttacks.markGuardHit(monster, this.elapsedMs);

    // 擴充模式（E3）：睡眠怪物受到直接傷害立即驚醒（本擊已於 computeSkillDamage 套用 +50% 暴擊率）
    if (this.expandedContent && monster.statuses.sleepMs > 0) {
      monster.statuses.sleepMs = 0;
    }

    const zenyMark = params.hitFlags?.['zenyMark'];
    if (typeof zenyMark === 'number' && zenyMark > 0 && this.deityRankFor('zeny_rain') > 0) {
      monster.statuses.zenyMarkMs = Math.max(monster.statuses.zenyMarkMs, zenyMark * 1000);
    }
    const hpBeforeHit = monster.hp;
    const baseDamage = result.damageBeforeOverflow ?? result.amount;
    this.applyRawDamageToMonster(monster, result.amount, result.crit, params.skillId, element,
      undefined, params.damagePart ?? params.part, params.feedbackDelayMs, result.critTier, suppressProcs,
      params.numberSeries, result.elementMult, hitSoundEvent, params.skillAtom);
    // 聖靈召喚神祇「靈魂充能」：每次擊殺累積 1 層，原作在確認目標倒下後立即加層。
    if (this.deityCombatRules && params.hitFlags?.['soulCharge'] && monster.dead) {
      this.soulCharge += 1;
      this.soulChargeAppliedAtMs = this.elapsedMs;
    }
    if (!suppressProcs) {
      runHitHooks(
        this.buildTalentHookHost(buffs),
        this.toHitHookTarget(monster),
        baseDamage,
        { skillId: params.skillId, isBasic: params.isBasic, crit: result.crit, part: params.part },
      );
    }
    if (result.lifestealHeal > 0) {
      const rate = result.lifestealHeal / baseDamage;
      const addedDamage = Math.min(result.amount, hpBeforeHit) - Math.min(baseDamage, hpBeforeHit);
      const heal = extraEcho ? Math.min(baseDamage, hpBeforeHit) * rate : result.lifestealHeal + addedDamage * rate;
      const hp = this.hp;
      this.healPlayer(heal, false);
      if (this.hp > hp) this.events.push({ type: 'life_drain', amount: this.hp - hp });
    }

    if (!suppressProcs && params.skillId === 'throw_stone' && !params.part && this.deityRankFor('throw_stone') > 0) {
      bounceThrowStone(this.buildSkillHost(buffs), monster, baseDamage, new Set([monster.id]));
    }

    const chargeRank = this.buffs.find((buff) => buff.id === 'swordDanceCharge')?.value ?? 0;
    if (!suppressProcs && params.isBasic && chargeRank > 0 && !params.part) {
      this.dischargeSwordDance(monster, baseDamage, chargeRank);
    }

    if (!monster.dead) {
      const { knockForce } = applyHitStatuses({
        statuses: monster.statuses,
        hitDamage: baseDamage,
        crit: result.crit,
        skillId: params.skillId,
        hitFlags: params.hitFlags,
        stats: this.stats,
        derived: this.derived,
        lowHp,
        monsterIsBoss: monster.tier !== MonsterTier.Normal,
        burnRampMult: getBurnRampMultiplier(this.hookState, this.elapsedMs / 1000),
        rng: this.rng,
      });

      if (this.expandedContent && !suppressProcs) {
        this.tryInflictMonsterExpandedStatuses(monster);
      }

      if (knockForce > 0 && monster.tier === MonsterTier.Normal) {
        const dx = monster.x - params.fromX;
        const dy = monster.y - params.fromY;
        const len = Math.hypot(dx, dy) || 1;
        monster.kx += (dx / len) * knockForce;
        monster.ky += (dy / len) * knockForce;
      }
      const oratioMark = params.hitFlags?.['oratioMark'];
      const oratioBurst = params.hitFlags?.['oratioBurst'];
      if (typeof oratioMark === 'number' && typeof oratioBurst === 'number') {
        this.applyMonsterSignum(monster.id, oratioMark, 2, baseDamage * oratioBurst);
      }
      if (params.skillId === 'ruwach' && this.deityRankFor('ruwach') > 0) {
        this.applyDeityStatus(monster.id, 'ruwach', { blind: 2 }, params.fromX, params.fromY);
        if (this.elapsedMs >= this.ruwachHealUntil) {
          this.ruwachHealUntil = this.elapsedMs + 1000;
          this.ruwachHealCount = 0;
        }
        if (this.ruwachHealCount < 5) {
          this.ruwachHealCount += 1;
          this.healPlayer(this.stats.maxHp * 0.002);
        }
      }
      if (!suppressProcs && params.skillId !== 'magnum' && this.buffs.some((buff) => buff.id === 'igniteWeapon')) {
        const duration = queryTalentExt(this.derived, 'magnumInferno') > 0 ? 5 : 10;
        this.applyMonsterBurn(monster.id, baseDamage, duration, 'magnum');
      }
    }

    if (endow) this.applyEndowSplash(monster, params.rawDamage);
  }

  /** 限制續玩及測試入口，保留塔和舊局的技能集合。 */
  private isRunSkillAllowed(id: string): boolean {
    return this.secondJobSkillRules || !isSecondJobSkill(id);
  }

  /** 還原火之獵殺的剩餘詠唱時間和施放位置。 */
  private restoreSightrasherCast(slot: RuntimeSkillSlot, value: unknown): void {
    if (!value || typeof value !== 'object') return;
    const { remainingMs, totalMs, ground } = value as Partial<{
      remainingMs: number; totalMs: number; ground: SkillGroundCast;
    }>;
    if (typeof remainingMs !== 'number' || typeof totalMs !== 'number' ||
      !Number.isFinite(remainingMs) || !Number.isFinite(totalMs) || remainingMs <= 0 || remainingMs > totalMs ||
      !ground?.origin || !ground.area ||
      ![ground.origin.x, ground.origin.y, ground.area.x, ground.area.y, ground.area.radius].every(Number.isFinite) ||
      ground.area.radius <= 0) return;
    slot.castingMs = remainingMs;
    slot.castingTotalMs = totalMs;
    slot.groundCast = ground;
  }

  /** 讓地屬性武器命中時震及鄰近敵人。濺射不觸發額外的裝備或附魔效果。 */
  private applyEndowSplash(target: RuntimeMonster, baseDamage: number): void {
    const { spec, splashFactor, splashRadius } = SECOND_JOB_SKILLS.endowQuake;
    const { x, y } = target;
    const host = this.buildSkillHost(this.getBuffSnapshot());
    host.emitFx(x, y, splashRadius, 'fx_endow_quake_hit', 350);
    host.emitSfx(spec.sound, skillHitVolume(spec.sound), 3);
    for (const victim of this.findEnemiesInRadius(x, y, splashRadius)) {
      if (victim.id === target.id) continue;
      host.dealDirectDamage({
        targetId: victim.id, rawDamage: baseDamage * splashFactor, skillId: spec.id, isBasic: false,
        element: spec.element, hitContext: { suppressEquipmentProcs: true }, fromX: x, fromY: y,
      });
    }
  }

  /** main @626683：普攻連鎖至 4 個額外目標，每次少 20% 初始電擊傷害。 */
  private dischargeSwordDance(target: RuntimeMonster, damage: number, rank: number): void {
    const visited = new Set([target.id]);
    const initial = damage * (0.6 + 0.05 * (rank - 1));
    let center = target;
    this.applyRawDamageToMonster(target, Math.max(1, Math.round(initial)), false, 'sword_dance', 'wind',
      undefined, 'Rayo (Deity)');
    for (let jump = 1; jump <= 4; jump++) {
      const next = this.monsters
        .filter((monster) => this.canTargetMonster(monster) && !visited.has(monster.id) &&
          Math.hypot(monster.x - center.x, monster.y - center.y) < 180)
        .sort((a, b) => compareTargetPriority(a, b)
          || Math.hypot(a.x - center.x, a.y - center.y) - Math.hypot(b.x - center.x, b.y - center.y))[0];
      if (!next) break;
      visited.add(next.id);
      this.events.push({ type: 'fx', x: next.x, y: next.y, radius: 45, fx: 'fx_sword_dance_chain', durationMs: 300 });
      this.applyRawDamageToMonster(next, Math.max(1, Math.round(initial * (1 - 0.2 * jump))), false,
        'sword_dance', 'wind', undefined, 'Rayo (Deity)');
      center = next;
    }
  }

  /** 碰撞或傷害已成立時，依技能時序送出畫面與聲音。 */
  private emitHitFeedback(fn: () => void, delayMs = 0): void {
    if (delayMs > 0) this.scheduled.push({ delayMs, fn });
    else fn();
  }

  /** 原子延後的命中聲保留可讀檔的事件。冰箭命中仍在播音時去重。 */
  private emitSkillHitSound(
    event: Extract<SkillAtomTask, { kind: 'playSound' }>['event'], skillId: string,
    delayMs = 0, skillAtom?: true,
  ): void {
    if (delayMs > 0 && skillAtom && skillId !== 'coldbolt') {
      this.atomHost.schedule(delayMs, { kind: 'playSound', event });
      return;
    }
    this.emitHitFeedback(() => {
      this.events.push(event);
      if (skillId === 'coldbolt' && !this.coldBoltIceHitEmitted) {
        this.coldBoltIceHitEmitted = true;
        this.events.push({ type: 'sfx', ...COLD_BOLT_ICE_HIT_SFX });
      }
    }, delayMs);
  }

  /** 在命中事件到期時提示傷害。怪物已離場時仍發出這次命中的事件。 */
  private presentMonsterHit(
    monster: RuntimeMonster | undefined, event: Extract<BattleEvent, { type: 'damage' }>, hurtSound?: string,
  ): void {
    if (monster) {
      monster.hitFlashMs = 120;
      if (!monster.dead && !event.status && monster.tier === MonsterTier.Normal &&
          !monster.meleeAnimLeftMs && !monster.rangedAnimLeftMs &&
          monster.statuses.freezeMs <= 0 && monster.statuses.stunMs <= 0 &&
          this.elapsedMs >= (monster.hurtAnimReadyAtMs ?? 0)) {
        monster.hurtAnimLeftMs = MONSTER_HURT_ANIMATION_MS;
        // 原作 N8 限制同一怪物每秒最多播放一次受擊動作。
        monster.hurtAnimReadyAtMs = this.elapsedMs + 1000;
      }
    }
    this.events.push(event);
    if (hurtSound) this.events.push({ type: 'sfx', sound: hurtSound, volume: 0.3, limit: 3 });
  }

  /** 更新怪物生命與戰鬥統計，並按設定呈現這次傷害。 */
  private applyRawDamageToMonster(
    monster: RuntimeMonster,
    amount: number,
    crit: boolean,
    skillId: string,
    element?: string,
    status?: 'poison' | 'burn' | 'bleed',
    part?: string,
    feedbackDelayMs?: number,
    critTier?: number,
    suppressProcs = false,
    numberSeries?: DamageNumberSeries,
    numberElementMult?: number,
    hitSound?: Extract<BattleEvent, { type: 'sfx' }>,
    skillAtom?: true,
  ): void {
    if (!this.canTargetMonster(monster) || amount <= 0) return;
    const clampedDamage = Math.min(monster.hp, amount);
    monster.hp -= amount;

    const killed = monster.hp <= 0;
    this.recordSkillDamage(skillId, part ?? status ?? 'Golpe', clampedDamage, amount, killed);

    const event: BattleEvent = {
      type: 'damage',
      x: monster.x,
      y: monster.y,
      amount,
      crit,
      ...(critTier !== undefined && { critTier }),
      isPlayerTarget: false,
      targetDefId: monster.defId,
      ...(numberSeries && { numberSeries, numberTargetId: monster.id }),
      ...(numberSeries && numberElementMult !== undefined && numberElementMult !== 1 && { numberElementMult }),
      ...(numberSeries && killed && { numberFinishedAtMs: this.elapsedMs + (feedbackDelayMs ?? 0) }),
      skillId,
      element,
      status,
      ...(part ? { part } : {}),
    };
    if (numberSeries && hitSound) cumulativeHitSounds.set(event, hitSound);
    const hurtSound = !killed && !status ? monster.def.hurtSound : undefined;
    if (skillAtom && feedbackDelayMs && feedbackDelayMs > 0) {
      this.atomHost.schedule(feedbackDelayMs, { kind: 'hitFeedback', targetId: monster.id, hurtSound, event });
    } else {
      this.emitHitFeedback(() => this.presentMonsterHit(monster, event, hurtSound), feedbackDelayMs);
    }

    if (killed) {
      this.killMonster(monster, suppressProcs);
    } else {
      this.bossAttacks.reactToDamage(monster, this.elapsedMs);
    }
  }

  private recordSkillDamage(
    skillId: string,
    part: string,
    effectiveDamage: number,
    hitAmount: number,
    killed: boolean,
  ): void {
    let entry = this.damageLogMap.get(skillId);
    if (!entry) {
      entry = {
        skillId,
        totalDamage: 0,
        hits: 0,
        kills: 0,
        maxHit: 0,
        sinceSec: Number((this.elapsedMs / 1000).toFixed(2)),
        byPart: {},
      };
      this.damageLogMap.set(skillId, entry);
    }
    entry.totalDamage += effectiveDamage;
    entry.hits += 1;
    if (killed) entry.kills += 1;
    if (hitAmount > entry.maxHit) entry.maxHit = hitAmount;
    entry.byPart[part] = (entry.byPart[part] ?? 0) + effectiveDamage;
  }

  private emitPetSpeech(speech: PetSpeechEvent): void {
    this.events.push({
      type: 'speech',
      x: this.playerX - 30,
      y: this.playerY + 10,
      textKey: speech.textKey,
      emote: speech.emote,
      ...(speech.sound ? { sound: speech.sound } : {}),
      durationMs: PET_SPEECH.bubbleDurationMs,
      fadeMs: PET_SPEECH.bubbleFadeMs,
    });
  }

  /** 處理怪物擊殺，依關卡規則記錄本局獎勵與地面掉落。 */
  private killMonster(monster: RuntimeMonster, suppressProcs = false): void {
    if (monster.dead) return;
    monster.dead = true;
    monster.hp = 0;
    this.bossAttacks.cancel(monster);

    if (monster.defId === 'tide_pillar') {
      this.events.push({
        type: 'monster_die', monsterId: monster.id, defId: monster.defId, tier: monster.tier, x: monster.x, y: monster.y,
      });
      return;
    }
    if (monster.defId === 'deep_tide_lord') {
      for (const pillar of this.monsters.filter(({ defId }) => defId === 'tide_pillar')) this.killMonster(pillar, true);
    }

    // 原作 killEnemy 的逃走台詞也用於未經低血檢查的一擊擊殺。
    if (monster.def.flee) {
      this.events.push({ type: 'announce', key: 'battle.ui.nameLine', args: {
        name: monster.def.announcementNameKey ?? monster.def.name, line: monster.def.flee.line,
      } });
      this.events.push({ type: 'fx', x: monster.x, y: monster.y, radius: 34, fx: 'fx_smoke', durationMs: 500 });
    }

    // 原作 killEnemy：`const s = e.def.flee ? void 0 : this.dieSounds.get(e.def.id); s && H.play(s, .3, 3)`。
    const dieSound = monster.def.flee ? undefined : (monster.def.deathSound ?? MONSTER_DIE_SOUNDS[monster.defId]);
    if (dieSound) {
      const castleHighOrc = monster.defId === 'high_orc' && this.config.isStory && this.waveState.script.stageId === 'prt_castle';
      this.events.push({ type: 'sfx', sound: dieSound, volume: castleHighOrc ? 0.8 : 0.3, limit: 3 });
    }

    const provokedUntil = this.provokedUntil.get(monster.id) ?? 0;
    this.provokedUntil.delete(monster.id);
    if (provokedUntil > this.elapsedMs) this.healPlayer(this.stats.maxHp * 0.02);
    if (!suppressProcs) runKillHooks(this.buildTalentHookHost(this.getBuffSnapshot()), this.toHitHookTarget(monster));

    if (monster.statuses.zenyMarkMs > 0 && this.deityRankFor('zeny_rain') > 0) {
      const mammonite = this.skills.find((slot) => slot.id === 'mammonite');
      if (mammonite) mammonite.cooldownMs = Math.max(0, mammonite.cooldownMs - 1000);
      if (!this.endless) {
        this.pickups.push({
          id: this.nextEntityId++, kind: 'zeny', x: monster.x, y: monster.y,
          value: (2 + Math.ceil(monster.def.exp / 2)) * this.stats.zenyMult,
          magnetizing: false, vacuum: false, dead: false,
        });
        this.events.push({ type: 'fx', x: monster.x, y: monster.y, radius: 35, fx: 'fx_zeny_payout', durationMs: 520 });
      }
    }

    this.kills += 1;
    if (this.config.character.pet) {
      const speech = petSpeechKill(this.petSpeech, this.elapsedMs, this.petRng);
      if (speech) this.emitPetSpeech(speech);
    }
    if (shouldCountMonsterKill(monster.defId, monster.isT3Unit)) {
      this.killsByMonster[monster.defId] = (this.killsByMonster[monster.defId] ?? 0) + 1;
    }

    let hasAliveGroupSibling = false;
    if (monster.tier !== MonsterTier.Normal) {
      this.bossKills += 1;
      if (monster.tier === MonsterTier.Mvp && !this.mvpsDefeated.includes(monster.defId)) {
        this.mvpsDefeated.push(monster.defId);
      }
      if (monster.defId === 'bacsojin' && this.waveState.festivalRare?.position === null) {
        this.awakenFestivalRare(monster);
      }
      // 同組頭目狂暴（對齊 `main-B5fPZH1M.js` `Co.killEnemy` `@636280` 與 `BossBrain.enrage` `@403887`）
      const enragedSiblings = enrageSiblingGroupBosses(monster, this.monsters);
      hasAliveGroupSibling = enragedSiblings.length > 0;
      for (const { monster: sibling, brainEnraged } of enragedSiblings) {
        if (brainEnraged) {
          this.events.push({ type: 'announce', key: 'battle.ui.fury' });
        }
        this.events.push({ type: 'boss_enrage', monsterId: sibling.id, defId: sibling.defId });
        this.events.push({
          type: 'announce',
          key: 'battle.ui.nameIsEnraged',
          args: { name: sibling.def.announcementNameKey ?? sibling.def.name },
        });
      }
    }

    // 連擊更新
    const comboRes = registerComboKill(this.combo);
    if (comboRes.tieredUp) {
      this.events.push({ type: 'combo_tier', tier: comboRes.tier, count: comboRes.count });
    }

    if (this.endless) {
      registerEndlessKill(this.endless, monster.id);
      this.events.push({
        type: 'monster_die',
        monsterId: monster.id,
        defId: monster.defId,
        tier: monster.tier,
        x: monster.x,
        y: monster.y,
      });
      return;
    }

    // 角色局外 Base / Job EXP 累計（對齊 Iw.kill）
    if (!this.dead) {
      const script = this.waveState.script;
      const mobExp = monster.exp * (monster.elite ? 5 : 1);
      const baseGain =
        mobExp *
        script.charExpMult *
        levelDiffExpPenalty(this.charTrackBaseLevel, monster.def.level);
      this.charBaseExpGained += baseGain;

      const overCap = this.charJobProgress.level - this.charJobStageCap;
      const jobPenalty = overCap < 0 ? 1 : JOB_CAP_DECAY_BASE ** (overCap + 1);
      const jobGain = baseGain * JOB_EXP_RATIO * (script.jobExpMult ?? 1) * jobPenalty;
      this.charJobExpGained += jobGain;
      if (script.jobCap !== undefined) this.advanceCharacterJob(jobGain);
      // 除錯事件只在作弊局或明確開啟時輸出，避免正常遊玩多餘的事件成本。
      if (this.cheat || this.config.debugEvents) {
        this.events.push({
          type: 'char_exp',
          defId: monster.defId,
          mobLevel: monster.def.level,
          charLevel: this.charTrackBaseLevel,
          baseGain,
          jobGain,
        });
      }
    }

    // Tier 3 復仇觸發
    triggerTier3Revenge(
      monster,
      this.monsters,
      this.difficulty,
      this.waveState.script.stageTier,
      this.rng,
    );

    // 計算掉落物
    const elapsedSec = this.elapsedMs / 1000;
    const dropRes = rollMonsterDeathDrops({
      monster,
      stageId: this.waveState.script.stageId,
      ground: {
        bounds: this.mapBounds, playerX: this.playerX, playerY: this.playerY, pickups: this.pickups,
      },
      difficulty: this.difficulty,
      stageTier: this.waveState.script.stageTier,
      isStory: Boolean(this.config.isStory),
      isSeason: this.waveState.script.isSeason,
      isArena: this.waveState.script.isArena,
      hasAliveGroupSibling,
      noEgg: this.noEgg,
      elapsedSec,
      lastMeatAtSec: this.lastMeatAtSec,
      playerHp: this.hp,
      playerMaxHp: this.stats.maxHp,
      discovery: this.stats.discovery,
      extraGemChance: this.stats.extraGemChance,
      potionDropMult: this.stats.potionDropMult,
      zenyMult: this.stats.zenyMult,
      expandedContent: this.expandedContent,
      bossLootRules: this.bossLootRules,
      rng: this.rng,
      nextPickupId: () => this.nextEntityId++,
    });
    if (dropRes.droppedMeat) this.lastMeatAtSec = elapsedSec;
    // 地上的球是獎勵提示。擊殺時即入本局獎勵，續玩或拾取時不重複發放。
    for (const pickup of dropRes.pickups) {
      if (pickup.kind === BattlePickupKind.Ball && pickup.ballIndex !== undefined) this.lootBalls.push(pickup.ballIndex);
    }

    this.events.push({
      type: 'monster_die',
      monsterId: monster.id,
      defId: monster.defId,
      tier: monster.tier,
      x: monster.x,
      y: monster.y,
    });
  }

  /** 原作 Iw.addJob。這一局實得的職業經驗決定下次擊殺採用的門檻。 */
  private advanceCharacterJob(gain: number): void {
    this.charJobProgress = grantExperience(this.charJobProgress, gain, this.charJobLimit, jobExperienceToNext);
  }

  /** 玩家投射物在發射後下一個模擬步才開始移動及碰撞。 */
  private updateProjectiles(dtSec: number, dtMs: number, firstNewProjectileId: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i]!;
      if (p.owner !== 'monster' && p.id >= firstNewProjectileId) continue;
      const oldX = p.x;
      const oldY = p.y;
      const travelSec = p.carry ? Math.max(0, Math.min(dtSec, p.ttlMs / 1000)) : dtSec;
      p.ttlMs -= dtMs;
      p.x += p.vx * travelSec;
      p.y += p.vy * travelSec;

      if (p.ttlMs <= 0 && !p.carry) {
        if (p.shakeOnShieldEnd) this.emitShieldEnd(p);
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.owner === 'monster') {
        if (!this.dead) {
          const dist = Math.hypot(this.playerX - p.x, this.playerY - p.y);
          if (dist <= p.radius + PLAYER_COLLISION_RADIUS) {
            const attacker = this.monsters.find((monster) => monster.id === p.attackerId && !monster.dead);
            const fallbackDefId = attacker
              ? undefined
              : p.skillId.startsWith('mob_')
                ? p.skillId.slice(4)
                : undefined;
            this.hurtPlayer(p.rawDamage, attacker, false, fallbackDefId, { hitSound: p.hitSound, kind: 'ranged' });
            this.projectiles.splice(i, 1);
          }
        }
        continue;
      }

      // 玩家投射物碰撞怪物。拖曳投射物沿本次移動的線段取樣。
      let consumed = false;
      const moveX = p.x - oldX;
      const moveY = p.y - oldY;
      const moveSq = moveX ** 2 + moveY ** 2;
      for (const m of this.monsters) {
        if (m.dead) continue;
        const reach = p.radius + m.radius;
        const relative = p.carry && moveSq > 0
          ? Math.max(0, Math.min(1, ((m.x - oldX) * moveX + (m.y - oldY) * moveY) / moveSq))
          : 1;
        const dx = m.x - (p.carry ? oldX + moveX * relative : p.x);
        const dy = m.y - (p.carry ? oldY + moveY * relative : p.y);
        if (dx * dx + dy * dy > reach * reach) continue;
        // 先排除未接觸的怪物，接觸後才查詢首領的隱藏狀態與既有命中。
        if (p.hitIds.has(m.id) || !this.canTargetMonster(m)) continue;

        p.hitIds.add(m.id);
        const carry = m.tier === MonsterTier.Normal && !m.isT3Unit ? p.carry : undefined;
        if (carry && !carry.targets.has(m)) carry.targets.set(m, { x: m.x - p.x, y: m.y - p.y });
        this.damageMonsterWithPipeline({
          monster: m,
          rawDamage: p.rawDamage,
          skillId: p.skillId,
          isBasic: p.isBasic,
          hitContext: p.hitContext,
          element: p.element,
          hitFlags: carry ? { ...p.hitFlags, knock: 0 } : p.hitFlags,
          fromX: p.x,
          fromY: p.y,
        });
        if (p.skillId === 'arrow_repel') {
          this.events.push({
            type: 'fx', x: m.x, y: m.y, radius: 40, fx: 'fx_arrow_repel_hit', durationMs: 220,
            targetX: m.x + p.vx * 0.12, targetY: m.y + p.vy * 0.12,
          });
        }
        if (p.pierceLeft <= 0) {
          consumed = true;
          break;
        }
        p.pierceLeft -= 1;
      }
      const expired = consumed || p.ttlMs <= 0;
      if (p.carry) this.updateProjectileCarry(p, p.carry, expired);
      if (expired) {
        if (p.shakeOnShieldEnd) this.emitShieldEnd(p);
        this.projectiles.splice(i, 1);
      }
    }
  }

  /** 首面盾牌消失時回報原作終點震動、塵土與敲擊聲。 */
  private emitShieldEnd(projectile: RuntimeProjectile): void {
    this.emitShake(120, 4);
    this.events.push(
      { type: 'fx', x: projectile.x, y: projectile.y, radius: projectile.radius, fx: 'fx_shield_bash_end', durationMs: 380 },
      { type: 'sfx', sound: 'ef_hit2', volume: skillHitVolume('ef_hit2'), limit: 3 },
    );
  }

  /** main Co.dragCarried、Co.vortexGather、Co.vortexCarry。 */
  private updateProjectileCarry(projectile: RuntimeProjectile, carry: ProjectileCarry, expired: boolean): void {
    const vortex = carry.kind === 'vortex';
    const speed = Math.hypot(projectile.vx, projectile.vy) || 1;
    const dirX = projectile.vx / speed;
    const dirY = projectile.vy / speed;
    const lead = vortex ? 0 : projectile.radius * 0.6;
    const x = projectile.x + dirX * lead;
    const y = projectile.y + dirY * lead;
    const { targets } = carry;
    if (vortex) {
      const radius = 70 * this.stats.areaMult;
      for (const monster of this.monsters) {
        if (monster.tier !== MonsterTier.Normal || monster.isT3Unit || !this.canTargetMonster(monster)
          || targets.has(monster) || Math.hypot(monster.x - x, monster.y - y) > radius) continue;
        targets.set(monster, { x: monster.x - x, y: monster.y - y });
      }
    }
    for (const monster of targets.keys()) {
      if (monster.dead) targets.delete(monster);
    }

    const count = targets.size;
    let index = 0;
    for (const [monster, offset] of targets) {
      if (vortex) {
        const angle = this.elapsedMs * 0.007 + index * 2 * Math.PI / count;
        const orbit = 18 + Math.min(40, count * 4);
        offset.x += (Math.cos(angle) * orbit - offset.x) * 0.18;
        offset.y += (Math.sin(angle) * orbit * 0.7 - offset.y) * 0.18;
      } else {
        const side = (index - (count - 1) / 2) * 34;
        const front = 10 - index % 2 * 22;
        offset.x += (-dirY * side + dirX * front - offset.x) * 0.2;
        offset.y += (dirX * side + dirY * front - offset.y) * 0.2;
      }
      monster.x = x + offset.x;
      monster.y = y + offset.y;
      monster.kx = monster.ky = 0;
      monster.statuses.stunMs = Math.max(monster.statuses.stunMs, 150);
      index += 1;
    }
    if (!expired || (!vortex && count === 0)) return;

    const radius = vortex ? 150 * this.stats.areaMult : 60 + 8 * Math.min(count, 8);
    const rawDamage = projectile.rawDamage * (vortex ? carry.multiplier : 0.4 + carry.multiplier * count);
    this.events.push(
      { type: 'boss_area_fx', area: { kind: 'circle', x, y, radius }, style: vortex ? 'wave' : 'charge' },
      {
        type: 'sfx',
        sound: vortex ? 'ef_magnumbreak' : 'ef_shieldpress',
        volume: vortex ? skillCastVolume('ef_magnumbreak', 0.45) : skillCastVolume('ef_shieldpress'),
        limit: 2,
      },
    );
    this.emitShake(vortex ? 200 : 160, vortex ? 5 : 3 + Math.min(count, 6));

    const hitFlags = { ...projectile.hitFlags, knock: vortex ? 150 : 90, sound: undefined };
    const host = this.buildSkillHost(this.getBuffSnapshot());
    const victims = vortex ? host.findEnemiesInRadius(x, y, radius, 'priority').slice(0, 8) : [...targets.keys()];
    for (const victim of victims) {
      host.dealDirectDamage({
        targetId: victim.id, skillId: projectile.skillId, rawDamage, isBasic: false,
        hitContext: projectile.hitContext,
        part: vortex ? 'Vórtice' : 'Aplastamiento (talento)', element: projectile.element, hitFlags,
        fromX: x, fromY: y,
      });
    }
  }

  /** 推進區域位置與命中計時，同一步中的火狩脈衝共用一個起音。 */
  private updateZones(dtSec: number, dtMs: number): void {
    let sightPulsePlayed = false;
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i]!;
      const pulseDtMs = Math.min(dtMs, z.ttlMs);
      z.ttlMs -= dtMs;
      if (z.ttlMs <= 0) {
        this.zones.splice(i, 1);
        if (!z.pulseThroughExpiry || pulseDtMs <= 0) continue;
      }

      // 環繞型（orbit）跟隨玩家旋轉
      if (z.kind === 'orbit' && z.orbitAngle !== undefined && z.orbitRadius !== undefined) {
        z.orbitAngle += (z.orbitSpeed ?? 2.8) * dtSec;
        z.x = this.playerX + Math.cos(z.orbitAngle) * z.orbitRadius;
        z.y = this.playerY + Math.sin(z.orbitAngle) * z.orbitRadius;
      }

      if (z.wallSpin) {
        const { x, y, speed } = z.wallSpin;
        const dx = z.x - x;
        const dy = (z.y - y) / 0.75;
        const angle = speed * dtSec;
        z.x = x + dx * Math.cos(angle) - dy * Math.sin(angle);
        z.y = y + (dx * Math.sin(angle) + dy * Math.cos(angle)) * 0.75;
      }

      if (z.sightPulse && z.nextSightPulseMs !== undefined && this.elapsedMs >= z.nextSightPulseMs) {
        z.nextSightPulseMs += MAGE_DEITY.sightPulseSeconds * 1000;
        if (!sightPulsePlayed) {
          this.events.push({ type: 'sfx', ...SIGHT_PULSE_SFX });
          sightPulsePlayed = true;
        }
        const host = this.buildSkillHost(this.getBuffSnapshot());
        host.emitFx(z.x, z.y, z.sightPulse.radius, 'fx_sightrasher', 450);
        hitDeityArea(host, { x: z.x, y: z.y, radius: z.sightPulse.radius, rawDamage: z.sightPulse.damage,
          skillId: 'sight', element: 'fire', hitFlags: { ...z.hitFlags, knock: 0 } }, 'Sightrasher');
      }

      z.tickAccMs += pulseDtMs;
      if (z.tickAccMs + 1e-6 < z.tickMs) continue;
      z.tickAccMs -= z.tickMs;

      if (z.healPerTick && z.healPerTick > 0) {
        if (Math.hypot(this.playerX - z.x, this.playerY - z.y) <= z.radius + PLAYER_COLLISION_RADIUS) {
          this.healPlayer(z.healPerTick);
        }
      }

      if (z.rawDamagePerTick > 0 && z.owner === 'player') this.applyZonePulse(z);
    }
  }

  /** 依地面、召喚及陷阱的觸發條件結算傷害對應的音效。 */
  private applyZonePulse(zone: RuntimeZone): void {
    if (zone.nearestTargetDelayMs !== undefined) {
      let target: RuntimeMonster | undefined;
      let nearest = zone.radius;
      for (const monster of this.monsters) {
        if (!this.canTargetMonster(monster)) continue;
        const distance = Math.hypot(monster.x - zone.x, monster.y - zone.y);
        if (distance > zone.radius || (target && (compareTargetPriority(monster, target) || distance - nearest) > 0)) continue;
        target = monster;
        nearest = distance;
      }
      if (target && this.skillAtomsRules && zone.skillId === 'summon_flora') {
        this.atomHost.schedule(zone.nearestTargetDelayMs, { kind: 'zoneHit', targetId: target.id,
          source: { skillId: zone.skillId, rawDamage: zone.rawDamagePerTick, element: zone.element,
            isBasic: false, fromX: zone.x, fromY: zone.y, hitFlags: zone.hitFlags ?? {} } });
      } else if (target) {
        this.scheduled.push({ delayMs: zone.nearestTargetDelayMs, fn: () => {
          if (this.canTargetMonster(target)) this.damageWithZone(zone, target);
        } });
      } else {
        // 召喚物附近沒有目標時，每 200 ms 重新搜尋。
        zone.tickAccMs += zone.tickMs - 200;
      }
      return;
    }
    if (zone.trapTriggers !== undefined) {
      if (!this.monsters.some((monster) => !monster.dead &&
        Math.hypot(monster.x - zone.x, monster.y - zone.y) <= 32)) return;
      this.events.push({ type: 'sfx', sound: 'ef_firehit', volume: skillCastVolume('ef_firehit'), limit: 3 });
      zone.trapTriggers--;
      // 每個陷阱每次爆炸只播放一聲。重裝後以 200 ms 間隔恢復偵測。
      if (zone.trapTriggers === 0) zone.ttlMs = 0;
      else zone.tickAccMs -= 800;
    }
    for (const monster of this.monsters) {
      if (monster.dead) continue;
      const reach = zone.radius + monster.radius;
      const dx = monster.x - zone.x;
      const dy = monster.y - zone.y;
      if (dx * dx + dy * dy <= reach * reach) this.damageWithZone(zone, monster);
    }
  }

  /** 讓區域傷害經過與其他命中相同的傷害及音效判定。 */
  private damageWithZone(zone: RuntimeZone, monster: RuntimeMonster): void {
    this.damageMonsterWithPipeline({
      monster,
      rawDamage: zone.rawDamagePerTick,
      skillId: zone.skillId,
      isBasic: false,
      hitContext: zone.hitContext,
      element: zone.element,
      hitFlags: zone.hitFlags,
      fromX: zone.x,
      fromY: zone.y,
    });
  }

  private getPlayerStatusModifiers(): AggregatedStatusModifiers | undefined {
    if (!this.expandedContent || this.playerStatuses.length === 0) return undefined;
    return computeStatusStatModifiers(this.playerStatuses);
  }

  private tickPlayerStatuses(dtMs: number, dtSec: number, buffs: ActiveBuffSnapshot): void {
    for (const key of Object.keys(this.playerStatusImmunityMs) as ExpandedStatusId[]) {
      const nextMs = (this.playerStatusImmunityMs[key] ?? 0) - dtMs;
      if (nextMs <= 0) {
        delete this.playerStatusImmunityMs[key];
      } else {
        this.playerStatusImmunityMs[key] = nextMs;
      }
    }

    if (this.playerStatuses.length === 0) return;
    const dotReduction = Math.min(0.75, Math.max(0, this.derived.ext['statusDotReduction'] ?? 0));
    const nextList: typeof this.playerStatuses = [];
    for (const active of this.playerStatuses) {
      const tick = tickActiveStatus(active, dtSec, this.hp, this.stats.maxHp);
      if (tick.damage > 0 && !this.cheat?.god && !this.pyramidLootProtected()) {
        const isReducedDot =
          dotReduction > 0 &&
          (active.id === 'poison' || active.id === 'bleed' || active.id === 'petrify');
        const appliedDmg = isReducedDot
          ? Math.min(tick.damage, Math.max(1, Math.round(tick.damage * (1 - dotReduction))))
          : tick.damage;
        const before = this.hp;
        this.hp = isReducedDot ? Math.max(tick.nextHp, this.hp - appliedDmg) : tick.nextHp;
        const source = { kind: 'status', statusId: active.id } as const;
        const lostHp = before - Math.max(0, this.hp);
        this.incomingDamage.record(source, lostHp);
        this.hitFlashMs = 150;
        this.events.push({
          type: 'damage',
          x: this.playerX,
          y: this.playerY,
          amount: appliedDmg,
          crit: false,
          isPlayerTarget: true,
          skillId: `status_${active.id}`,
        });
        if (this.hp <= 0) {
          this.handlePlayerDeath(buffs, source, lostHp);
          return;
        }
        if (this.tryTriggerYggdrasilBrew()) {
          return;
        }
      }
      if (tick.expired || !tick.nextState) {
        if (isHardCcStatus(active.id)) {
          this.playerStatusImmunityMs[active.id] = HARD_CC_IMMUNITY_SEC * 1000;
        }
      } else {
        nextList.push({
          id: tick.nextState.id,
          remainingSec: tick.nextState.remainingSec,
          durationSec: active.durationSec,
          tickAccSec: tick.nextState.tickAccSec,
          stacks: tick.nextState.stacks,
        });
      }
    }
    this.playerStatuses = nextList;
  }

  private applyExpandedStatusesToMonster(
    monster: RuntimeMonster,
    inflictors: readonly { readonly statusId: 'sleep' | 'curse' | 'silence' | 'freeze'; readonly chance: number }[],
  ): void {
    if (!this.expandedContent || monster.dead || inflictors.length === 0) return;
    const attrs =
      getMonsterAttributes(monster.defId) ?? getOriginalMonsterAttributes(monster.defId);
    const targetStats = deriveMonsterStatusStats(monster.def.level);
    const targetProfile = {
      tier: monster.tier,
      element: attrs?.element,
      race: attrs?.race,
    };

    for (const inflictor of inflictors) {
      const existingMs =
        inflictor.statusId === 'sleep'
          ? monster.statuses.sleepMs
          : inflictor.statusId === 'curse'
            ? monster.statuses.curseMs
            : inflictor.statusId === 'silence'
              ? monster.statuses.silenceMs
              : monster.statuses.freezeMs;
      const existing: ActiveStatusInstance | null =
        existingMs > 0
          ? { id: inflictor.statusId, remainingSec: existingMs / 1000, tickAccSec: 0, stacks: 1 }
          : null;
      const res = evaluateStatusApplication({
        statusId: inflictor.statusId,
        direction: 'player_to_monster',
        expandedContent: true,
        baseChance: inflictor.chance,
        targetStats,
        targetProfile,
        existing,
        rng: this.rng,
      });
      if (!res.applied || !res.nextState) continue;
      const nextMs = Math.round(res.nextState.remainingSec * 1000);
      if (inflictor.statusId === 'sleep') {
        monster.statuses.sleepMs = Math.max(monster.statuses.sleepMs, nextMs);
      } else if (inflictor.statusId === 'curse') {
        monster.statuses.curseMs = Math.max(monster.statuses.curseMs, nextMs);
      } else if (inflictor.statusId === 'silence') {
        monster.statuses.silenceMs = Math.max(monster.statuses.silenceMs, nextMs);
      } else if (inflictor.statusId === 'freeze') {
        monster.statuses.freezeMs = Math.max(monster.statuses.freezeMs, nextMs);
      }
    }
  }

  private tryInflictMonsterExpandedStatuses(monster: RuntimeMonster): void {
    if (!this.expandedContent || monster.dead) return;
    const cardInflictors = this.loadout.expandedStatusInflictors;
    const testInflictors = this.config.testStatusInflictors;
    if (cardInflictors.length === 0 && (!testInflictors || testInflictors.length === 0)) return;
    const allInflictors = testInflictors?.length
      ? [...cardInflictors, ...testInflictors]
      : cardInflictors;
    this.applyExpandedStatusesToMonster(monster, allInflictors);
  }

  private tryInflictMonsterOnHitTakenStatuses(attacker: RuntimeMonster, melee: boolean): void {
    if (!this.expandedContent || attacker.dead) return;
    const mods = this.loadout.expandedStatusOnHitTaken;
    if (mods.length === 0) return;
    const matched = mods.filter((mod) => !mod.melee || melee);
    if (matched.length === 0) return;
    this.applyExpandedStatusesToMonster(attacker, matched);
  }

  private tryInflictPlayerStatus(monsterDefId: string): void {
    if (!this.expandedContent || this.dead) return;
    const attack = getMonsterStatusAttack(monsterDefId);
    if (!attack) return;
    this.applyPlayerExpandedStatus(attack.statusId, attack.chance);
  }

  private applyPlayerExpandedStatus(statusId: ExpandedStatusId, chance: number): void {
    if (!this.expandedContent || this.dead || this.invulnMs > 0) return;

    const immuneByCooldown = (this.playerStatusImmunityMs[statusId] ?? 0) > 0;
    const existingEntry = this.playerStatuses.find((s) => s.id === statusId) ?? null;
    const currentMods = this.getPlayerStatusModifiers();
    const effectiveLuk = currentMods?.lukOverride ?? this.stats.luk;
    const bonusResist = Math.min(0.8, Math.max(0, this.derived.ext['statusResist'] ?? 0));
    const baseChance = chance * (1 - bonusResist);
    const baseDurationSec =
      bonusResist > 0
        ? getExpandedStatus(statusId).baseDurationSec * (1 - bonusResist)
        : undefined;

    const result = evaluateStatusApplication({
      statusId,
      direction: 'monster_to_player',
      expandedContent: true,
      baseChance,
      baseDurationSec,
      targetStats: {
        vit: this.stats.vit,
        int: this.stats.int,
        agi: this.stats.agi,
        luk: effectiveLuk,
      },
      targetProfile: immuneByCooldown ? { immuneStatuses: [statusId] } : undefined,
      existing: existingEntry,
      rng: this.rng,
    });

    if (!result.applied || !result.nextState) return;
    const nextEntry = {
      id: result.nextState.id,
      remainingSec: result.nextState.remainingSec,
      durationSec: Math.max(existingEntry?.durationSec ?? 0, result.durationSec),
      tickAccSec: result.nextState.tickAccSec,
      stacks: result.nextState.stacks,
    };
    if (existingEntry) {
      this.playerStatuses = this.playerStatuses.map((s) => (s.id === nextEntry.id ? nextEntry : s));
    } else {
      this.playerStatuses.push(nextEntry);
    }
  }

  /** E4 天地樹果釀：每局一次，HP 降至 <= 20% MaxHP 時回復指定比例 MaxHP 並清除所有擴充異常狀態。 */
  private tryTriggerYggdrasilBrew(): boolean {
    if (!this.expandedContent || this.dead || this.yggdrasilBrewUsed) return false;
    if (this.hp <= 0 || this.hp > this.stats.maxHp * 0.2) return false;
    const healRatio = Math.min(0.8, Math.max(0, this.derived.ext['yggdrasilBrewHeal'] ?? 0));
    if (healRatio <= 0) return false;

    this.yggdrasilBrewUsed = true;
    this.playerStatuses = [];
    this.healPlayer(Math.max(1, Math.round(this.stats.maxHp * healRatio)), true);
    return true;
  }

  /** 結算一次受擊。投射物確實造成傷害或消耗護盾時，播放該投射物的專用命中聲。 */
  private hurtPlayer(
    rawDamage: number,
    attacker: RuntimeMonster | undefined,
    trueDamage: boolean,
    attackerDefIdOverride?: string,
    { melee = false, hitSound, kind, skillKey }: {
      readonly melee?: boolean;
      readonly hitSound?: string;
      readonly kind?: 'ranged' | 'boss' | 'explosion' | 'meteor';
      readonly skillKey?: string;
    } = {},
  ): void {
    if (this.cheat?.god || this.dead || this.invulnMs > 0 || this.pyramidLootProtected()) return;

    const buffs = this.getBuffSnapshot();
    const statusMods = this.getPlayerStatusModifiers();
    const incomingCrit = Boolean(
      !trueDamage &&
        statusMods &&
        statusMods.incomingCritBonus > 0 &&
        this.rng() < statusMods.incomingCritBonus,
    );
    const attackerCurseMult =
      this.expandedContent && attacker && attacker.statuses.curseMs > 0 ? 0.75 : 1;
    let elem4Mult = 1;
    const attackerDefId = attacker?.defId ?? attackerDefIdOverride;
    if (this.expandedContent && !trueDamage && attackerDefId) {
      const elem4Red = Math.min(0.6, Math.max(0, this.derived.ext['elem4Reduction'] ?? 0));
      if (elem4Red > 0) {
        const attrs =
          getMonsterAttributes(attackerDefId) ?? getOriginalMonsterAttributes(attackerDefId);
        if (
          attrs &&
          (attrs.element === MonsterElement.Water ||
            attrs.element === MonsterElement.Fire ||
            attrs.element === MonsterElement.Wind ||
            attrs.element === MonsterElement.Earth)
        ) {
          elem4Mult = 1 - elem4Red;
        }
      }
    }
    const effectiveRawDamage =
      rawDamage *
      (this.isInsideYggdrasil() ? 0.85 : 1) *
      attackerCurseMult *
      elem4Mult *
      (incomingCrit ? 1.5 : 1);
    const effectiveStats = statusMods
      ? {
          ...this.stats,
          flee:
            Math.max(
              0,
              this.stats.flee -
                (statusMods.lukOverride !== null
                  ? LUK_FLEE_PER_POINT * Math.max(0, this.stats.luk - statusMods.lukOverride)
                  : 0),
            ) * statusMods.fleeMult,
          def: Math.round(this.stats.def * statusMods.defMult),
        }
      : this.stats;
    const effectiveBuffs =
      statusMods && statusMods.fleeMult < 1
        ? { ...buffs, flee: buffs.flee * statusMods.fleeMult }
        : buffs;

    const res = computeMonsterDamageToPlayer({
      rawDamage: effectiveRawDamage,
      trueDamage,
      attackerWeakFactor: attacker && attacker.statuses.weakMs > 0 ? attacker.statuses.weakFactor : 0,
      stats: effectiveStats,
      buffs: effectiveBuffs,
      shield: this.shield,
      expandedContent: this.expandedContent,
      attackerDefId: attacker?.defId ?? attackerDefIdOverride,
      expandedCardDefenseModifiers: this.loadout.expandedDefenseModifiers,
      rng: this.rng,
    });

    if (res.dodged || res.blocked || res.consumedKaupe || res.guarded) {
      this.events.push({ type: 'player_avoid', blocked: !res.dodged, defId: attackerDefId });
    }
    if (res.consumedKaupe) {
      if (this.spendBuff('kaupe')) {
        resolveKaupeCounter(this.buildTalentHookHost(buffs), attacker ? this.toHitHookTarget(attacker) : undefined);
      }
      return;
    }

    if (res.guarded) resolveAutoGuardBlock(this.buildTalentHookHost(buffs));
    if (res.dodged || res.blocked) return;

    if (hitSound && (res.hpDamage > 0 || res.shieldAbsorbed > 0)) {
      this.events.push({ type: 'sfx', sound: hitSound, ...MONSTER_ATTACK_SFX_OPTIONS });
    }

    this.shield = Math.max(0, this.shield - res.shieldAbsorbed);

    const hurt = runHurtHooks(
      this.buildTalentHookHost(trueDamage ? buffs : { ...buffs, autoguard: 0 }),
      res.hpDamage,
      attacker ? this.toHitHookTarget(attacker) : undefined,
    );
    if (hurt.kaizelSaved) return;
    let hpDamage = hurt.damage;
    if (hpDamage > 0 && attacker && !attacker.dead && this.buffs.some((buff) => buff.id === 'armoredCart')) {
      this.applyDeityStatus(attacker.id, 'enlarge_weight', { knock: 320 }, this.playerX, this.playerY);
      this.events.push({ type: 'fx', x: attacker.x, y: attacker.y, radius: 34, fx: 'fx_armored_cart_hit', durationMs: 260 });
    }
    if (hpDamage > 0 && this.bastion) {
      const absorbed = Math.min(hpDamage, this.bastion.remaining);
      this.bastion.remaining -= absorbed;
      this.bastion.absorbed += absorbed;
      hpDamage -= absorbed;
      if (this.bastion.remaining <= 0) this.burstBastion();
    }

    const lostHp = Math.min(this.hp, hpDamage);
    const damageSource: IncomingDamageSource = attackerDefId && kind !== 'meteor'
      ? { kind: melee ? 'melee' : kind ?? 'boss', monsterId: attackerDefId, skillKey }
      : { kind: kind === 'meteor' ? 'meteor' : 'hazard' };
    if (hpDamage > 0) {
      this.incomingDamage.record(damageSource, lostHp);
      this.hp -= hpDamage;
      this.hitFlashMs = 150;
      if (this.expandedContent && this.playerStatuses.length > 0) {
        const wake = applyDamageToActiveStatuses(this.playerStatuses, hpDamage);
        if (wake.broken.length > 0) {
          const remainingSet = new Set<ActiveStatusInstance>(wake.remaining);
          this.playerStatuses = this.playerStatuses.filter((s) => remainingSet.has(s));
          for (const brokenId of wake.broken) {
            if (isHardCcStatus(brokenId)) {
              this.playerStatusImmunityMs[brokenId] = HARD_CC_IMMUNITY_SEC * 1000;
            }
          }
        }
      }
      if (this.config.character.pet) {
        const speech = petSpeechHurt(this.petSpeech, this.hp + hpDamage, this.hp, this.stats.maxHp, this.elapsedMs, this.petRng);
        if (speech) this.emitPetSpeech(speech);
      }
      this.events.push({
        type: 'damage',
        x: this.playerX,
        y: this.playerY,
        amount: hpDamage,
        crit: incomingCrit,
        isPlayerTarget: true,
        skillId: attacker ? `mob_${attacker.defId}` : attackerDefIdOverride ? `mob_${attackerDefIdOverride}` : 'hazard',
      });

      const counter = attacker && this.skills.find((slot) => slot.id === 'counter_kick');
      if (attacker && counter) {
        counterPlayerHit(counter, this.toSkillTargetRef(attacker), this.buildSkillHost(buffs));
      }

      // 堅韌（Endure）反傷
      if (attacker && !attacker.dead && this.derived.endureReflect > 0 && buffs.reduction > 0) {
        const reflect = Math.max(1, Math.round(rawDamage * this.derived.endureReflect));
        this.applyRawDamageToMonster(attacker, reflect, false, 'endure');
      }
    }

    // 死亡判定與復活（revives 或 Kaizel 增益）
    if (this.hp <= 0) {
      this.handlePlayerDeath(buffs, damageSource, lostHp);
      return;
    }

    // 擴充模式：一般怪物接觸或一般投射物命中後判定附帶異常狀態（頭目不施加）
    if (this.expandedContent && !trueDamage && hpDamage > 0) {
      const sourceDefId =
        attacker
          ? attacker.tier === MonsterTier.Normal
            ? attacker.defId
            : undefined
          : attackerDefIdOverride && getMonster(attackerDefIdOverride)?.tier === MonsterTier.Normal
            ? attackerDefIdOverride
            : undefined;
      if (sourceDefId) {
        this.tryInflictPlayerStatus(sourceDefId);
      }
    }

    // 擴充模式：受怪物近戰物理攻擊命中時觸發卡片反制異常狀態（例如卡崙卡片 50% 反凍）
    if (this.expandedContent && melee && !trueDamage && (hpDamage > 0 || res.shieldAbsorbed > 0) && attacker && !attacker.dead) {
      this.tryInflictMonsterOnHitTakenStatuses(attacker, true);
    }

    if (hpDamage > 0 && this.hp > 0) {
      this.tryTriggerYggdrasilBrew();
    }
  }

  /** 處理致死傷害。凱澤爾救援在消耗增益時播放一次復活聲。 */
  private handlePlayerDeath(buffs: ActiveBuffSnapshot, source: IncomingDamageSource, lostHp: number): void {
    if (buffs.kaizel || this.revivesUsed < this.stats.revives) {
      if (buffs.kaizel) {
        this.events.push({ type: 'sfx', sound: 'ef_angelus', volume: skillCastVolume('ef_angelus', 0.6) });
        this.buffs = this.buffs.filter((b) => b.id !== 'kaizel');
      } else {
        this.revivesUsed += 1;
      }
      this.hp = this.stats.maxHp;
      this.invulnMs = 1500;
      this.playerStatuses = [];
      this.playerStatusImmunityMs = {};
      for (const m of this.monsters) {
        if (m.dead || m.tier !== MonsterTier.Normal) continue;
        const dx = m.x - this.playerX;
        const dy = m.y - this.playerY;
        const dist = Math.hypot(dx, dy);
        if (dist < REVIVE_KNOCKBACK_RADIUS && dist > 0.01) {
          m.kx += (dx / dist) * REVIVE_KNOCKBACK_FORCE;
          m.ky += (dy / dist) * REVIVE_KNOCKBACK_FORCE;
        }
      }
      this.events.push({
        type: 'revive',
        x: this.playerX,
        y: this.playerY,
        revivesLeft: Math.max(0, this.stats.revives - this.revivesUsed),
      });
      return;
    }

    this.hp = 0;
    this.dead = true;
    this.incomingDamage.markFatal(source, lostHp);
    this.deathTimerMs = DEATH_TRANSITION_SEC * 1000;
    // 原作 hurtPlayer 死亡：H.play("player_clothes", .6)
    this.events.push({ type: 'sfx', sound: 'player_clothes', volume: 0.6 });
    if (this.config.character.pet) {
      this.emitPetSpeech(petSpeechDeath(this.petSpeech, this.elapsedMs, this.petRng));
    }
  }

  private healPlayer(amount: number, emitEvent = true): void {
    if (this.dead || amount <= 0) return;
    const prev = this.hp;
    this.hp = Math.min(this.stats.maxHp, this.hp + amount * (this.isInsideYggdrasil() ? 2 : 1));
    const healed = Math.round(this.hp - prev);
    if (emitEvent && healed > 0) {
      this.events.push({ type: 'heal', x: this.playerX, y: this.playerY, amount: healed });
    }
  }

  private applyBleedHeal(amount: number): void {
    const nowSec = this.elapsedMs / 1000;
    if (nowSec >= this.bleedHealResetSec) {
      this.bleedHealResetSec = nowSec + 1;
      this.bleedHealLeft = this.stats.maxHp * BLEED_HEAL_CAP_PER_SEC_PCT;
    }
    const grant = Math.min(this.bleedHealLeft, amount);
    if (grant > 0) {
      this.bleedHealLeft -= grant;
      this.healPlayer(grant, false);
    }
  }

  /** 依本局的經驗曲線結算升級與選卡，允許同一次拾取跨越多個等級。 */
  private gainRunExp(rawExp: number): void {
    if (rawExp <= 0 || this.dead) return;
    this.exp += rawExp * this.stats.expMult;

    let levelsGained = 0;
    while (this.exp >= this.expNext) {
      this.exp -= this.expNext;
      this.level += 1;
      this.expNext = expRequiredForLevel(this.level, this.config.earlyExpRules);
      this.pendingLevelUps += 1;
      levelsGained += 1;
      this.events.push({ type: 'level_up', level: this.level });
      // 原作 leveledUp：H.play("levelup", .6)
      this.events.push({ type: 'sfx', sound: 'levelup', volume: 0.6 });
    }

    if (levelsGained > 0) {
      this.recomputeStats(false);
      this.healPlayer(this.stats.maxHp * this.stats.levelUpHeal * levelsGained);
      if (this.isBankMode()) {
        this.bankedLevels += levelsGained;
      } else if (this.phase === BattlePhase.Running) {
        this.openLevelPicker('level');
      }
    }
  }

  /** 讀取依關卡、已開箱數與目前折扣計算的價格。 */
  private getChestCost(): number {
    return battleChestCost(this.waveState.script.stageId, this.chestsOpened, this.stats.chestDiscount);
  }

  /** 接觸寶箱時重新確認資格。只有開啟或存入成功才移除地面寶箱。 */
  private tryOpenChest(): boolean {
    if (this.phase !== BattlePhase.Running) return false;
    const cost = this.getChestCost();
    if (this.zeny < cost) {
      if (this.elapsedMs >= this.nextChestMessageAtMs) {
        this.events.push({ type: 'chest_insufficient_zeny', have: this.zeny, cost });
        this.nextChestMessageAtMs = this.elapsedMs + 2500;
      }
      return false;
    }

    const banking = this.isBankMode();
    // 原作在一般模式先擲出內容。所有選項用盡時只給經驗，不收費或提高下次價格。
    const choices = banking ? [] : this.rollCurrentChestChoices();
    if (!banking && choices.length === 0) {
      this.events.push({ type: 'chest_open' });
      this.gainRunExp(30);
      return true;
    }

    const free = this.rng() < this.stats.freeChest;
    const paid = free ? 0 : cost;
    this.zeny -= paid;
    this.chestsOpened += 1;
    this.events.push({ type: 'chest_open' });
    if (banking) {
      this.bankedChestCosts.push(paid);
      this.events.push(
        { type: 'sfx', sound: 'ef_coin', volume: 0.5 },
        { type: 'loot_message', key: free ? '¡Cofre gratis! Guardado en Subidas' : 'Cofre guardado en Subidas' },
      );
    } else {
      if (free) this.events.push({ type: 'loot_message', key: 'battle.ui.freeChest' });
      this.openChestPicker(choices, paid);
    }
    return true;
  }

  /** 顯示已結算費用的寶箱選項。保留費用供選單與續玩快照使用。 */
  private openChestPicker(choices: BattlePickerChoice[], paid: number): void {
    this.pendingChestCost = paid;
    this.events.push({ type: 'sfx', sound: 'ef_coin', volume: 0.5 });
    this.pendingPicker = createPickerState({
      source: 'chest',
      chestCost: paid,
      choices,
      rerollsLeft: this.perksLeft.reroll,
      rerollCardsLeft: this.perksLeft.reroll_card,
      banishesLeft: this.perksLeft.banish,
      banishUpsLeft: this.perksLeft.banish_up,
      focusesLeft: this.perksLeft.focus,
      focusedIds: this.focusedIds,
      banishedIds: this.banishedIds,
    });
    this.phase = 'picker';
  }

  /** 以小幅定期效果支援角色。無有效目標時保留專屬技能冷卻。 */
  private castPetSignature(pet: RuntimeBattlePet): boolean {
    const { kind, value, duration, element } = pet.signature;
    const host = this.buildSkillHost(this.getBuffSnapshot());
    let x = this.playerX;
    let y = this.playerY;
    if (kind === PetSignatureKind.Heal) {
      if (this.hp >= this.stats.maxHp) return false;
      this.healPlayer(Math.max(1, Math.round(this.stats.maxHp * value)));
    } else if (kind === PetSignatureKind.Shield) {
      const shield = Math.max(1, Math.round(this.stats.maxHp * value));
      if (this.shield >= shield) return false;
      host.grantShield(shield);
    } else if (kind === PetSignatureKind.Speed) {
      this.addOrRefreshBuff('speed', value, (duration ?? 3) * 1000);
    } else {
      const target = host.findNearestEnemy(240);
      if (!target) return false;
      x = target.x;
      y = target.y;
      if (kind === PetSignatureKind.Slow) {
        this.applyMonsterSlow(target.id, value, duration ?? 3);
      } else {
        host.dealDirectDamage({
          targetId: target.id, skillId: 'pet.training.damage', rawDamage: value,
          isBasic: false, element: element ?? 'neutral', fromX: pet.x, fromY: pet.y,
        });
      }
    }
    const fx = kind === PetSignatureKind.Damage ? 'str_firehit1' : kind === PetSignatureKind.Slow ? 'str_freeze' : 'str_holyhit';
    this.events.push({ type: 'fx', x, y, radius: 24, fx, strKey: fx, durationMs: 400 });
    return true;
  }

  /** 依局內規則及即時 HP 判斷是否需要地上的肉。 */
  private canCollectMeat(): boolean {
    return this.config.meatPickupRules === false || this.hp < this.stats.maxHp;
  }

  /** 發放尚未結算的地面獎勵。節慶球在擊殺時已列入本局獎勵。 */
  private collectPickup(p: RuntimePickup, silent = false): void {
    if (p.kind === BattlePickupKind.Meat && !this.canCollectMeat()) return;
    this.events.push({
      type: 'pickup',
      kind: p.kind,
      x: p.x,
      y: p.y,
      value: p.value,
      itemId: p.itemId,
    });

    switch (p.kind) {
      case BattlePickupKind.Gem:
        this.gainRunExp(p.value);
        if (!silent) this.events.push({ type: 'sfx', ...GEM_PICKUP_SFX });
        break;
      case BattlePickupKind.Magnet:
        for (const pickup of this.pickups) {
          if (pickup.dead || pickup.kind === BattlePickupKind.Magnet || pickup.kind === BattlePickupKind.Meat) continue;
          pickup.magnetizing = pickup.vacuum = true;
        }
        this.events.push({ type: 'sfx', sound: 'ef_blessing', volume: 0.5 });
        break;
      case BattlePickupKind.Meat:
        this.healPlayer(p.value * this.stats.potionMult);
        // 原作 collect meat：H.play("heal", .4)
        this.events.push({ type: 'sfx', sound: 'heal', volume: 0.4 });
        break;
      case BattlePickupKind.Zeny:
        this.zeny += p.value;
        this.events.push({ type: 'sfx', ...ZENY_PICKUP_SFX });
        break;
      case BattlePickupKind.Gear:
        this.events.push({ type: 'sfx', sound: 'ef_angelus', volume: 0.35, limit: 2 });
        if (p.itemId !== undefined) {
          const gear = this.rollGear(`drop_${this.waveState.script.stageId}_${this.nextEntityId++}`, p.itemId, p.quality ?? RarityIndex.Common);
          this.lootGear.push(gear);
          if (!silent) {
            this.events.push({
              type: 'drop_reveal',
              id: gear.uid,
              kind: 'gear',
              itemId: gear.itemId,
              quality: gear.quality ?? 0,
              tier: gear.tier,
              affixes: gear.affixes,
              ...(gear.affixPoolRules && { affixPoolRules: gear.affixPoolRules }),
            });
          }
        }
        break;
      case BattlePickupKind.Card:
        this.events.push({ type: 'sfx', sound: 'ef_angelus', volume: 0.35, limit: 2 });
        if (p.itemId !== undefined) {
          this.lootCards.push(p.itemId);
          if (!silent) {
            this.events.push({
              type: 'drop_reveal',
              id: `card_${p.id}`,
              kind: 'card',
              itemId: p.itemId,
              quality: Math.max(0, p.quality ?? 0),
            });
          }
        }
        break;
      case BattlePickupKind.Egg:
        this.events.push({ type: 'sfx', sound: 'ef_angelus', volume: 0.35, limit: 2 });
        if (p.itemId !== undefined) {
          this.lootEggs.push(p.itemId);
          if (!silent) {
            this.events.push({
              type: 'drop_reveal',
              id: `egg_${p.id}`,
              kind: 'egg',
              itemId: p.itemId,
              quality: Math.max(0, p.quality ?? 0),
            });
          }
        }
        break;
      case BattlePickupKind.Jewel:
        if (p.jewelKey) {
          this.lootJewels.push(p.jewelKey);
          if (!silent) {
            this.events.push({ type: 'sfx', sound: 'bs_refinesuccess', volume: 0.45 });
          }
        }
        break;
      case BattlePickupKind.Ball:
        if (!silent) this.events.push({ type: 'sfx', sound: 'bs_refinesuccess', volume: 0.5 });
        break;
      default:
        break;
    }
  }

  /** 用本局上鎖的技能池規則抽卡。塔樓可提供獨立的固定 RNG。 */
  private rollCurrentLevelChoices(rngOverride?: () => number): BattlePickerChoice[] {
    return rollLevelUpChoices({
      jobId: this.config.character.job,
      promotionId: this.config.character.promotion,
      skillPoolRules: this.config.skillPoolRules,
      maxSkills: maxSkillSlotsForRank(this.derived.jobRank),
      learnedTalentSkills: this.loadout.learnedSkills,
      weaponType: this.loadout.weaponType,
      hasShield: this.loadout.hasShield,
      slots: this.skillSlots,
      activeSkills: this.skills,
      passiveRanks: this.passiveRanks,
      passiveValues: this.passives,
      discovery: this.stats.discovery,
      easyMode: this.difficulty.easy === 1,
      banishedIds: this.banishedIds,
      focusedIds: this.focusedIds,
      rng: rngOverride ?? this.rng,
    });
  }

  /** 寶箱重抽是否採用只從寶箱池抽的新規則；舊續玩與舊重播維持原行為。 */
  private get chestRerollRules(): boolean {
    return this.config.chestRerollRules !== false;
  }

  /** 整手重抽寶箱：最多重骰 {@link CHEST_REROLL_ATTEMPTS} 次，取與目前組合重疊最低的一手。 */
  private rerollChestChoices(
    previous: readonly BattlePickerChoice[], useNewRules: boolean,
  ): BattlePickerChoice[] {
    if (!useNewRules) return this.rollCurrentChestChoices();
    let best: BattlePickerChoice[] = previous.slice();
    let bestScore = Number.POSITIVE_INFINITY;
    for (let attempt = 0; attempt < CHEST_REROLL_ATTEMPTS; attempt++) {
      const rolled = this.rollCurrentChestChoices();
      const score = chestRerollOverlap(rolled, previous);
      if (score < bestScore) {
        best = rolled;
        bestScore = score;
      }
      if (score === 0) break;
    }
    return best;
  }

  /** 單卡重抽寶箱：只重骰同一格，抽到與原卡不同的結果才回傳。 */
  private rollChestSlotReplacement(target: BattlePickerChoice): BattlePickerChoice | undefined {
    const slot = target.descriptionKey as Parameters<typeof rollChestSlotChoice>[1];
    return rollChestSlotChoice({
      discovery: this.stats.discovery,
      easyMode: this.difficulty.easy === 1,
      banishedIds: this.banishedIds,
      focusedIds: this.focusedIds,
      occupiedSlots: this.runItemSlots,
      expandedContent: this.expandedContent,
      damagePotionRules: this.config.damagePotionRules,
      rng: this.rng,
    }, slot, chestChoiceKey(target));
  }

  private rollCurrentChestChoices(): BattlePickerChoice[] {
    return rollChestChoices({
      discovery: this.stats.discovery,
      easyMode: this.difficulty.easy === 1,
      banishedIds: this.banishedIds,
      focusedIds: this.focusedIds,
      occupiedSlots: this.runItemSlots,
      expandedContent: this.expandedContent,
      damagePotionRules: this.config.damagePotionRules,
      rng: this.rng,
    });
  }

  private openLevelPicker(source: 'level' | 'bank'): void {
    const choices = this.rollCurrentLevelChoices();
    this.pendingPicker = createPickerState({
      source,
      level: this.level,
      choices,
      rerollsLeft: this.perksLeft.reroll,
      rerollCardsLeft: this.perksLeft.reroll_card,
      banishesLeft: this.perksLeft.banish,
      banishUpsLeft: this.perksLeft.banish_up,
      focusesLeft: this.perksLeft.focus,
      focusedIds: this.focusedIds,
      banishedIds: this.banishedIds,
    });
    this.phase = 'picker';
  }

  /** 將升級卡的被動加成合併至現有進度，並支援舊存檔倍率。 */
  private nextPassiveBonuses(choice: BattlePickerChoice): PassiveBonuses | undefined {
    const spec = PASSIVE_SKILL_SPECS[choice.targetId];
    if (!spec) return undefined;
    const current = passiveBonuses(spec.stats, this.passives[choice.targetId]);
    const bonuses = choice.passiveBonuses ?? rollPassiveBonuses(spec.stats, choice.amount ?? 1);
    return Object.fromEntries(Object.keys(spec.stats).map((stat) => [stat, (current[stat] ?? 0) + (bonuses[stat] ?? 0)]));
  }

  /** 更新已選卡片改動的戰鬥進度。 */
  private applyPickerChoice(choice: BattlePickerChoice): void {
    switch (choice.kind) {
      case BattlePickerChoiceKind.Heal:
        this.healPlayer(choice.amount ?? 50);
        break;
      case BattlePickerChoiceKind.Zeny:
        this.zeny += choice.amount ?? 50;
        break;
      case BattlePickerChoiceKind.NewSkill:
        if (ACTIVE_SKILL_SPECS[choice.targetId]) {
          if (!this.skills.some((s) => s.id === choice.targetId)) {
            this.skills.push(createRuntimeSkillSlot(choice.targetId, false));
            if (!this.skillSlots.includes(choice.targetId)) {
              this.skillSlots.push(choice.targetId);
            }
          }
        }
        break;
      case BattlePickerChoiceKind.UpgradeSkill: {
        const slot = this.skills.find((s) => s.id === choice.targetId);
        if (slot && choice.aspect && choice.amount !== undefined) {
          applySkillUpgrade(slot, {
            aspect: choice.aspect,
            rarity: choice.rarity,
            amount: choice.amount,
          });
        }
        break;
      }
      case BattlePickerChoiceKind.Passive: {
        const next = this.nextPassiveBonuses(choice);
        if (isPassiveSkill(choice.targetId) && next) {
          this.passives[choice.targetId] = next;
          this.passiveRanks[choice.targetId] = (this.passiveRanks[choice.targetId] ?? 0) + 1;
          if (!this.skillSlots.includes(choice.targetId)) {
            this.skillSlots.push(choice.targetId);
          }
          this.recomputeStats(false);
        }
        break;
      }
      case BattlePickerChoiceKind.RunItem: {
        const val = choice.amount ?? 0.1;
        const slotId = this.resolveRunItemSlot(choice.descriptionKey, choice.targetId);
        if (slotId) {
          this.chooseRunItem(slotId, choice.targetId, val, choice.rarity);
          this.recomputeStats(false);
        }
        break;
      }
      case BattlePickerChoiceKind.Deity: {
        this.setSkillDeity(choice.targetId);
        break;
      }
      default:
        break;
    }
  }

  private checkVictoryCondition(dtMs: number): void {
    if (this.config.isStory || this.endless) return;
    const rare = this.waveState.festivalRare;
    const allBossesSpawned = this.waveState.nextBossIndex >= this.waveState.script.bosses.length && (!rare || rare.spawned);
    const anyBossAlive = this.monsters.some((m) => !m.dead && (m.tier === MonsterTier.Mini || m.tier === MonsterTier.Mvp));

    if (this.victoryGraceMs === null && allBossesSpawned && this.waveState.script.bosses.length > 0 && !anyBossAlive) {
      this.victoryGraceMs = VICTORY_LOOT_GRACE_SEC * 1000;
      this.lootUntilMs = Math.round(this.elapsedMs + VICTORY_LOOT_GRACE_SEC * 1000);
      if (this.waveState.script.stageId === 'pyramid') {
        // 原作 clearMobs 直接清場，不計擊殺或掉落。
        for (const monster of this.monsters) {
          if (monster.dead || monster.tier !== MonsterTier.Normal) continue;
          monster.dead = true;
          monster.hp = 0;
          this.events.push({ type: 'fx', x: monster.x, y: monster.y, radius: 22, fx: 'fx_smoke' });
        }
        this.removeDeadMonsters();
      }
      // 勝利後全圖吸取地上所有經驗與戰利品
      for (const p of this.pickups) {
        if (!p.dead && p.kind !== BattlePickupKind.Chest) {
          p.magnetizing = p.kind !== BattlePickupKind.Meat || this.canCollectMeat();
          p.vacuum = true;
        }
      }
      return;
    }

    if (this.victoryGraceMs !== null) {
      this.victoryGraceMs -= dtMs;
      if (this.victoryGraceMs <= 0) {
        this.finishBattle(true, false);
      }
    }
  }

  /** 原作 pyramidLootProtected 涵蓋最後頭目倒地至拾取倒數之間的那一幀。 */
  private pyramidLootProtected(): boolean {
    const { script, nextBossIndex } = this.waveState;
    if (script.stageId !== 'pyramid') return false;
    if (this.lootUntilMs !== null) return true;
    const last = script.bosses.at(-1);
    return !!last && nextBossIndex >= script.bosses.length && this.mvpsDefeated.includes(last.id)
      && !this.monsters.some((monster) => !monster.dead && monster.tier !== MonsterTier.Normal);
  }

  private buildDamageLogSnapshot(): readonly BattleSkillDamageEntry[] {
    return [...this.damageLogMap.values()]
      .sort((a, b) => b.totalDamage - a.totalDamage)
      .map((entry) => ({
        skillId: entry.skillId,
        totalDamage: Math.round(entry.totalDamage),
        hits: entry.hits,
        kills: entry.kills,
        maxHit: Math.round(entry.maxHit),
        sinceSec: entry.sinceSec,
        byPart: { ...entry.byPart },
      }));
  }

  /** 原作 `kp.choose`（`soul_linker-JI7_ZzFw.js` `@2592836`）：同槽同物疊加與取最高品質；同槽異物直接替換。 */
  private chooseRunItem(
    slot: BattleRunItemSlotId,
    itemId: string,
    value: number,
    quality: number,
    slots = this.runItemSlots,
  ): void {
    const existing = slots.get(slot);
    const sameItem = existing?.item === itemId;
    slots.set(slot, {
      item: itemId,
      vals: sameItem ? [...existing.vals, value] : [value],
      quality: sameItem ? Math.max(existing.quality, quality) : quality,
    });
  }

  /** 優先依道具規格決定槽位，舊卡沒有對應規格時使用保存欄位。 */
  private resolveRunItemSlot(slotOrKey: string | undefined, itemId: string): BattleRunItemSlotId | null {
    const spec =
      RUN_ITEM_SPECS[itemId] ?? (this.expandedContent ? EXPANDED_RUN_ITEM_SPECS[itemId] : undefined);
    if (spec) return spec.slot;
    if (
      slotOrKey === 'potion' ||
      slotOrKey === 'elixir' ||
      slotOrKey === 'blessing' ||
      slotOrKey === 'dish' ||
      slotOrKey === 'deity' ||
      slotOrKey === 'skill'
    ) {
      return slotOrKey;
    }
    return null;
  }

  /** 查找現行技能神祇，並讀取仍放在神器槽的舊存檔。 */
  private getSkillDeityEntry(slots = this.runItemSlots) {
    const skillSlot = slots.get('skill');
    if (skillSlot) return skillSlot;
    const deitySlot = slots.get('deity');
    return deitySlot && !RUN_ITEM_SPECS[deitySlot.item] && !EXPANDED_RUN_ITEM_SPECS[deitySlot.item]
      ? deitySlot
      : undefined;
  }

  private deityRankFor(skillId: string): number {
    const entry = this.getSkillDeityEntry();
    return entry?.item === skillId ? entry.vals.length : 0;
  }

  private getSkillDeityRank(): number {
    return this.getSkillDeityEntry()?.vals.length ?? 0;
  }

  private hasSkillDeity(): boolean {
    return this.getSkillDeityEntry() !== undefined;
  }

  /** 原作 `Co.skillDeitySkills()`（`main-B5fPZH1M.js` `@568710`）：已學主動技＋基本普攻皆可作為 Deity 目標。 */
  private skillDeityEligibleSkills(): string[] {
    const list = this.skills
      .filter((s) => !s.isBasic && !isSecondJobSkill(s.id) && Boolean(ACTIVE_SKILL_SPECS[s.id]))
      .map((s) => s.id);
    const basic = this.skills.find((s) => s.isBasic);
    if (basic && ACTIVE_SKILL_SPECS[basic.id]) {
      list.push(basic.id);
    }
    return list;
  }

  private needsSkillDeity(): boolean {
    if (this.endless || this.level < SKILL_DEITY_RULE.level || this.hasSkillDeity()) return false;
    return this.skillDeityEligibleSkills().length > 0;
  }

  /** 原作 `Co.askSkillDeity()`（`main-B5fPZH1M.js` `@568857`）：達 Lv 20 且未選 Deity 時開啟選擇視窗。 */
  private askSkillDeity(): boolean {
    if (!this.needsSkillDeity()) return false;
    const eligible = this.skillDeityEligibleSkills();
    if (eligible.length === 0) return false;
    this.skillDeityPending = true;
    const rank = Math.max(1, skillDeityRankForLevel(this.level));
    const choices: BattlePickerChoice[] = eligible.map((skillId) => {
      const spec = ACTIVE_SKILL_SPECS[skillId];
      return {
        id: `deity:${skillId}`,
        kind: 'deity',
        targetId: skillId,
        rarity: 4,
        titleKey: spec?.name ?? skillId,
        descriptionKey: '',
        descriptionArgs: { n: rank },
        icon: spec?.icon ?? '',
        badgeKey: 'skill.picker.deity',
        subKey: 'battle.ui.rankN',
      };
    });
    this.pendingPicker = createPickerState({
      source: 'deity',
      level: this.level,
      choices,
      rerollsLeft: 0,
      rerollCardsLeft: 0,
      banishesLeft: 0,
      banishUpsLeft: 0,
      focusesLeft: 0,
      focusedIds: this.focusedIds,
      banishedIds: this.banishedIds,
    });
    this.phase = 'picker';
    return true;
  }

  /** 原作 `Co.setSkillDeity(e)`（`main-B5fPZH1M.js` `@569360`）。 */
  private setSkillDeity(skillId: string): void {
    this.runItemSlots.set('skill', this.skillDeitySlot(skillId));
    this.skillDeityPending = false;
    this.recomputeStats(false);
  }

  /** 建立技能神祇槽位，預覽及確認均依目前等級選用階級。 */
  private skillDeitySlot(skillId: string) {
    const rank = Math.max(1, skillDeityRankForLevel(this.level));
    return { item: skillId, vals: Array.from({ length: rank }, () => 1), quality: 4 };
  }

  /** 原作 `Co.syncSkillDeity()`（`main-B5fPZH1M.js` `@569496`）：依 `JJ(level)` 每 10 級自動升階。 */
  private syncSkillDeity(): void {
    const entry = this.runItemSlots.get('skill');
    if (!entry) return;
    const targetRank = skillDeityRankForLevel(this.level);
    if (targetRank > 0 && entry.vals.length !== targetRank) {
      entry.vals = Array.from({ length: targetRank }, () => 1);
    }
  }

  /** 將技能神祇的修飾合併到指定的計算結果。 */
  private statsWithSkillDeity(
    base: Pick<ComputedBattleStats, 'stats' | 'derived'>, skillId: string, rank: number,
  ): Pick<ComputedBattleStats, 'stats' | 'derived'> {
    const deity = computeSkillDeityMod(skillId, rank);
    if (!deity) return base;
    const { stats, derived } = base;
    const mod = addSkillMod(stats.skillMods[skillId] ?? createEmptySkillMod(), deity.mod);
    return {
      stats: { ...stats, skillMods: { ...stats.skillMods, [skillId]: mod } },
      derived: Object.keys(deity.hit).length ? {
        ...derived,
        skillHitMods: {
          ...derived.skillHitMods,
          [skillId]: { ...derived.skillHitMods[skillId], ...deity.hit },
        },
      } : derived,
    };
  }

  /** 加總本局被動及寶箱卡在遞減前的點數，供選卡顯示。 */
  private playerRunCardBonuses(): Readonly<Record<string, number>> {
    const totals: Record<string, number> = {};
    for (const [id, progress] of Object.entries(this.passives)) {
      const spec = PASSIVE_SKILL_SPECS[id];
      if (!spec || (typeof progress === 'number' && progress <= 0)) continue;
      for (const [key, amount] of Object.entries(passiveBonuses(spec.stats, progress))) {
        totals[key] = (totals[key] ?? 0) + amount;
      }
    }
    for (const [slot, { item, vals }] of this.runItemSlots) {
      if (slot === 'deity' || slot === 'skill') continue;
      const spec = RUN_ITEM_SPECS[item] ?? (this.expandedContent ? EXPANDED_RUN_ITEM_SPECS[item] : undefined);
      for (const effect of spec?.effects ?? []) {
        totals[effect.key] = (totals[effect.key] ?? 0) + runItemStatBonus(vals, effect);
      }
    }
    return totals;
  }

  /** 以道具 ID 索引局內槽位，供屬性規則讀取。 */
  private toItemKeyedRunItems(slots = this.runItemSlots): Readonly<
    Record<string, { readonly stacks: number; readonly vals: readonly number[]; readonly quality: number }>
  > {
    const out: Record<string, { readonly stacks: number; readonly vals: readonly number[]; readonly quality: number }> = {};
    for (const entry of slots.values()) {
      out[entry.item] = { stacks: entry.vals.length, vals: [...entry.vals], quality: entry.quality };
    }
    return out;
  }

  private toPublicRunItemSlots(): Readonly<Partial<Record<BattleRunItemSlotId, BattleRunItemSlotEntry>>> {
    const out: Partial<Record<BattleRunItemSlotId, BattleRunItemSlotEntry>> = {};
    for (const [slotId, entry] of this.runItemSlots) {
      out[slotId] = {
        item: entry.item,
        vals: [...entry.vals],
        quality: entry.quality,
      };
    }
    return out;
  }

  private awakenFestivalRare(position: { readonly x: number; readonly y: number }): void {
    const { isWalkable, width, height } = this.mapBounds;
    const point = isWalkable ? nearestWalkablePoint(isWalkable, width, height, position.x, position.y) : position;
    this.waveState.festivalRare = startFestivalRitual({ x: point.x, y: point.y }, this.elapsedMs / 1000);
    this.waveState.mvpEnrageAtSec = null;
    this.events.push(
      { type: 'sfx', sound: 'ef_poisonattack', volume: 0.5, limit: 2 },
      { type: 'announce', key: 'battle.ui.somethingStirsBeneathTheLake' },
    );
  }

  /** 產生全局獎勵摘要，並保留職業經驗因關卡衰減或四捨五入歸零的原因。 */
  private finishBattle(victory: boolean, aborted: boolean): void {
    this.phase = victory ? 'victory' : 'defeat';
    this.lootUntilMs = null;
    this.pendingPicker = null;
    const jobExpGained = Math.round(this.charJobExpGained);
    const { jobCap, stageTier } = this.waveState.script;
    const roundedToZero = jobExpGained === 0 && this.charJobExpGained > 0;
    // 舊快照可能已將少量職業經驗取整為零，仍可從關卡門檻及基本經驗解釋結果。
    const zeroJobExpStageCap = jobExpGained === 0 && this.charBaseExpGained > 0
      && jobCap !== undefined && this.config.character.jobLevel >= this.charJobStageCap
      ? { level: jobCap, rank: stageJobRank(stageTier) } : undefined;
    this.summary = {
      victory,
      aborted,
      ...(this.cheat && { cheat: this.cheat }),
      stageId: this.waveState.script.stageId,
      elapsedMs: Math.round(this.elapsedMs),
      levelReached: this.level,
      kills: this.kills,
      bossKills: this.bossKills,
      bestCombo: this.combo.best,
      baseExpGained: Math.round(this.charBaseExpGained),
      jobExpGained,
      ...(roundedToZero && { jobExpRoundedToZero: true as const }),
      ...(zeroJobExpStageCap !== undefined && { zeroJobExpStageCap }),
      zenyEarned: this.zeny,
      kafraEarned: this.kafra,
      mvpsDefeated: [...this.mvpsDefeated],
      lootGear: [...this.lootGear],
      lootCards: [...this.lootCards],
      lootEggs: [...this.lootEggs],
      lootJewels: [...this.lootJewels],
      runBalls: [...this.lootBalls],
      killsByMonster: { ...this.killsByMonster },
      damageBySkill: this.buildDamageLogSnapshot(),
      ...(!victory && !aborted && { incomingDamage: this.incomingDamage.summary() }),
      ...(this.endless ? { endless: toEndlessSummary(this.endless) } : {}),
    };
    this.events.push({ type: 'battle_end', victory });
  }

  /** 推進無盡之塔樓層狀態機：intro/rest -> fight -> clear/fail -> 樓層選卡 -> 下一層與主題切換（對齊 bundle Xz）。 */
  private tickEndless(dtMs: number, dtSec: number): void {
    const endless = this.endless;
    if (!endless || endless.state === 'done' || endless.state === 'pick') return;

    if (endless.combo > 0) {
      endless.comboLeftMs -= dtMs;
      if (endless.comboLeftMs <= 0) {
        endless.combo = 0;
        endless.comboLeftMs = 0;
      }
    }

    if (endless.state === 'intro' || endless.state === 'rest') {
      endless.leftMs -= dtMs;
      if (endless.leftMs <= 0) {
        this.startEndlessFloor(endless);
      }
      return;
    }

    const spec = endless.spec;
    // 1.5 秒後依序生成樓層頭目
    if (
      endless.bossesSpawned < spec.bosses.length &&
      endless.leftMs <= (spec.seconds - spec.bossSpawnAfterSeconds) * 1000
    ) {
      const bossSpec = spec.bosses[endless.bossesSpawned]!;
      const angle = (endless.bossesSpawned / Math.max(1, spec.bosses.length)) * Math.PI * 2 + this.rng() * 0.5;
      const dist = 360;
      const x = Math.max(64, Math.min(this.mapBounds.width - 64, this.playerX + Math.cos(angle) * dist));
      const y = Math.max(64, Math.min(this.mapBounds.height - 64, this.playerY + Math.sin(angle) * dist));
      this.spawnEndlessMonster(endless, bossSpec.id, bossSpec.kind, bossSpec.hp, bossSpec.damage, bossSpec.speedMultiplier, x, y);
      endless.bossesSpawned += 1;
    }

    // 一般怪生成（依樓層主題池 Ps/hA 與 perSecond）
    endless.leftMs -= dtMs;
    if (spec.perSecond > 0 && spec.pool.length > 0) {
      endless.spawnAcc = Math.min(3, endless.spawnAcc + dtSec * spec.perSecond);
      let alive = this.monsters.reduce((n, m) => n + (m.dead ? 0 : 1), 0);
      while (endless.spawnAcc >= 1 && alive < spec.maximumAlive) {
        endless.spawnAcc -= 1;
        const defId = spec.pool[Math.min(spec.pool.length - 1, Math.floor(this.rng() * spec.pool.length))]!;
        const pt = pickSpawnPoint(this.playerX, this.playerY, this.mapBounds, 320, 560, this.rng);
        this.spawnEndlessMonster(endless, defId, 'mob', spec.targetMonsterHp, spec.targetMonsterDamage, 1, pt.x, pt.y);
        alive += 1;
      }
    }

    const bossRemaining =
      endless.bossesSpawned < spec.bosses.length ||
      endless.bossIds.some((id) => this.monsters.some((m) => m.id === id && !m.dead));

    if (spec.mvp && !bossRemaining) {
      this.completeEndlessFloor(endless);
      return;
    }

    if (endless.leftMs <= 0) {
      if (bossRemaining) {
        endless.failedReason = 'boss';
        endless.state = 'done';
        endless.announcementKey = 'battle.announcement.theBossesAreStillAliveRunOver';
        this.finishBattle(false, false);
      } else if (endless.floorScore < endless.quota) {
        endless.failedReason = 'quota';
        endless.state = 'done';
        endless.announcementKey = 'battle.announcement.youDidnTReachTheFloorPointsRunOver';
        this.finishBattle(false, false);
      } else {
        this.completeEndlessFloor(endless);
      }
    }
  }

  private startEndlessFloor(endless: MutableEndlessState): void {
    const spec = endless.spec;
    endless.state = 'fight';
    endless.leftMs = spec.seconds * 1000;
    endless.spawnAcc = 0;
    endless.bossesSpawned = 0;
    endless.bossIds = [];
    endless.counted.clear();
    endless.floorScore = 0;
    endless.quota = spec.minimumScore;
    if (spec.mvp && spec.bosses[0]) {
      endless.announcementKey = 'battle.announcement.floorNMvpNameHasAppeared';
      endless.announcementArgs = { n: spec.floor, name: spec.bosses[0].id };
    } else if (spec.bosses.length > 0) {
      endless.announcementKey = 'battle.announcement.floorNBossesIncoming';
      endless.announcementArgs = { n: spec.floor };
    } else {
      endless.announcementKey = 'battle.announcement.floorN';
      endless.announcementArgs = { n: spec.floor };
    }
  }

  private spawnEndlessMonster(
    endless: MutableEndlessState,
    defId: string,
    kind: TowerKillKind,
    targetHp: number,
    targetDamage: number,
    speedMult: number,
    x: number,
    y: number,
  ): void {
    const monster = createRuntimeMonster({
      id: this.nextEntityId++,
      defId,
      x,
      y,
      elapsedSec: this.elapsedMs / 1000,
      difficulty: this.difficulty,
      stageTier: 1,
      gemExpMult: 0,
      elite: false,
      speedMult,
    });
    if (!monster) return;
    const hp = Math.max(1, Math.round(targetHp));
    const dmg = Math.max(1, targetDamage);
    monster.hp = hp;
    monster.maxHp = hp;
    monster.baseDamage = dmg;
    monster.damage = dmg;
    this.addMonster(monster);
    endless.counted.set(monster.id, kind);
    if (kind !== TowerKillKind.Mob) {
      endless.bossIds.push(monster.id);
      this.events.push({ type: 'boss_announce', defId: monster.defId, tier: kind, x, y });
    }
    this.events.push({
      type: 'monster_spawn',
      monsterId: monster.id,
      defId: monster.defId,
      tier: monster.tier,
      elite: false,
      x,
      y,
    });
  }

  private completeEndlessFloor(endless: MutableEndlessState): void {
    const res = clearEndlessFloor(endless);
    // 過層清怪並回復 25% 最大生命（對齊 bundle Uz = 0.25）
    this.monsters.length = 0;
    this.monstersById.clear();
    const heal = Math.round(this.stats.maxHp * TOWER_RULES.healAfterFloor);
    if (heal > 0 && !this.dead) {
      this.hp = Math.min(this.stats.maxHp, this.hp + heal);
      this.events.push({ type: 'heal', x: this.playerX, y: this.playerY, amount: heal });
    }
    this.events.push({ type: 'tower_floor_clear', floor: res.clearedFloor, points: res.points });

    if (res.completedAll) {
      this.finishBattle(true, false);
      return;
    }

    // 過層發放 1 次樓層選卡，選完後切入 5 秒休息期並觸發新區塊主題事件
    this.level += 1;
    this.recomputeStats(false);
    // 原作 offerCard：樓層模式（preset/floors）以固定種子抽卡（seed ^ Math.imul(floor, 2654435761)）。
    const choices = endless.floors
      ? this.rollCurrentLevelChoices(createMulberry32(towerFloorCardSeed(this.seed, res.nextFloor ?? res.clearedFloor + 1)))
      : this.rollCurrentLevelChoices();
    if (choices.length > 0) {
      this.pendingPicker = createPickerState({
        source: 'deity',
        level: res.nextFloor,
        choices,
        rerollsLeft: this.perksLeft.reroll,
        rerollCardsLeft: this.perksLeft.reroll_card,
        banishesLeft: this.perksLeft.banish,
        banishUpsLeft: this.perksLeft.banish_up,
        focusesLeft: this.perksLeft.focus,
        focusedIds: this.focusedIds,
        banishedIds: this.banishedIds,
      });
      this.phase = 'picker';
    } else {
      const themeEvent = resumeEndlessAfterPick(endless);
      if (themeEvent) {
        this.events.push({ type: 'tower_theme', block: themeEvent.block, themeId: themeEvent.themeId });
      }
    }
  }
}

/** 建立新的純 TypeScript 戰鬥模擬器實例 */
export function createBattleSimulator(): BattleSimulator {
  return new DefaultBattleSimulator();
}
