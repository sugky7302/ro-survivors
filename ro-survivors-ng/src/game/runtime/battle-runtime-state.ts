import type { MirrorImage } from '../skills/mirror-image';
import type { PracticeTargets } from '../modes/training/practice-targets';
import { createGearEffectState, type GearEffectState } from '../equipment/gear-effects/gear-effect-state';
import { IncomingDamageLog } from '../combat/incoming-damage-log';
import { LATEST_SKILL_ATOMS_RULES } from '../skills/skill-programs.catalog';
import type { SkillAtomTask } from '../skills/skill-atom-types';
import type { GearInstance } from '../inventory/account-stash';
import type { PerkId } from '../achievements/achievement-catalog.schema';
import { JOB_LEVEL_CAP, type LevelProgress } from '../characters/character-growth.rules';
import type { DifficultyConfig } from '../difficulty/difficulty.types';
import { MonsterTier } from '../monsters/monster.constants';
import type { RunCheatState, RunSnapshotV1 } from '../saves/run-session/run-snapshot';
import type { ExpandedStatusId } from '../combat/status-effects/status-effect.constants';
import type { MutableEndlessState } from '../modes/endless-tower/endless-tower';
import type { DeityDash, SkillHitContext, Vending, SkillPoint } from '../skills/skill-execution-host';
import type { RuntimeBuff } from '../saves/run-session/pyramid-snapshot';
import { MonsterChaseNavigation } from '../spawning/monster-chase-navigation';
import type { RuntimeBattlePet } from '../pets/battle-pet';
import { createMulberry32, type RandomStream as BattleRandom } from '@engine';
import { BossAttackController } from '../bosses/controller';
import { createPetSpeechState, type PetSpeechState } from '../pets/pet-speech';
import { DEFAULT_MAP_BOUNDS, REGEN5_INTERVAL_SEC, expRequiredForLevel } from '../combat/battle-constants';
import { BattlePhase, type BattleMapBounds } from './battle-input';
import type { BattleEvent } from '../events/battle-event';
import type { BattleInitConfig } from './battle-init';
import type { BattleMonsterState } from '../monsters/monster-state';
import type { BattlePickerState } from '../progression/picker-state';
import type { BattlePlayerState, BattleRunItemSlotId } from '../characters/player-state';
import type { BattleSummary } from './battle-summary';
import type { BattleZoneState } from '../combat/area-state';
import { type MutableComboState, createComboState } from '../combat/combo-system';
import { createTalentHookRuntimeState, type TalentHookRuntimeState } from '../talents/talent-hooks';
import type { SkillHitFlags } from '../skills/skill-specs.schema';
import type { RuntimePickup } from '../loot/loot-system';
import type { PassiveProgress } from '../characters/stats/passive-upgrade';
import type { BattleDerivedPower, BattleLoadoutSummary } from '../characters/stats/compute-battle-stats';
import type { RuntimeSkillSlot } from '../skills/skill-executor';
import type { RuntimeMonster, WaveSpawnerState } from '../spawning/wave-spawner';

/** 記錄隨投射物牽引的目標與倍率，供命中和續玩還原。 */
export interface ProjectileCarry {
  readonly kind: 'drag' | 'vortex';
  readonly multiplier: number;
  readonly targets: Map<RuntimeMonster, { x: number; y: number }>;
}

/** 霜棺爆裂待結算的來源座標與傷害，在同一次擊殺連鎖內消耗。 */
export interface FrostCoffinBurst {
  readonly x: number;
  readonly y: number;
  readonly damage: number;
}

/** 模擬中的投射物。發射時保存來源與音效，讓遠程攻擊可在來源死亡後結算。 */
export interface RuntimeProjectile {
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
  /** 裂空產生的分裂投射物不再分裂。 */
  readonly skyrendSplit?: boolean;
  shakeOnShieldEnd?: boolean;
}

/** 怪物一般攻擊沿用既有音量，每種音效最多同時播放三個聲部。 */
export const MONSTER_ATTACK_SFX_OPTIONS = { volume: 0.3, limit: 3 } as const;

/** 記錄地面與召喚效果的脈衝時間，以及陷阱剩餘觸發次數。 */
export interface RuntimeZone {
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

/** 記錄守護護盾目前可吸收的傷害與到期時間。 */
export interface ActiveBastion {
  remaining: number;
  absorbed: number;
  expiresMs: number;
}

export const VENDING_LANDING_MS = 260;

/** 販賣機的當步狀態、動作時間與已鎖定目標。 */
export interface ActiveVending {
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

/** 局內依技能累計的傷害與命中統計，由模擬器更新。 */
export interface MutableDamageEntry {
  readonly skillId: string;
  totalDamage: number;
  hits: number;
  kills: number;
  maxHit: number;
  sinceSec: number;
  readonly byPart: Record<string, number>;
}

/** 舊閉包與新原子共用排程，以保留同一步的插入次序。 */
export type ScheduledAction = { delayMs: number } & (
  { readonly fn: () => void } | { readonly atom: SkillAtomTask }
);

/** 原作 soul_linker：在技能效果發生時觸發，包含延遲命中與神祇效果。 */
export const SKILL_EFFECT_SHAKES: Readonly<Record<string, readonly [durationMs: number, magnitude: number] | undefined>> = {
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
export const RUN_PICKUP_KINDS = new Set(['gem', 'meat', 'zeny', 'chest', 'gear', 'card', 'egg', 'jewel', 'ball', 'shrine', 'magnet']);

/** 單格局內道具及其品質，保留藉由槽位讀取的資料。 */
export type RuntimeRunItemSlot = { item: string; vals: number[]; quality: number };

/** 依槽位維護局內的道具。 */
export type RuntimeRunItemSlots = Map<BattleRunItemSlotId, RuntimeRunItemSlot>;

/** 單局模擬的可變狀態，由模擬器持有並在初始化時重設。 */
export class BattleRuntimeState {
  config!: BattleInitConfig;
  training?: PracticeTargets;
  rng: BattleRandom = createMulberry32(0);
  seed = 0;
  petRng: () => number = Math.random;
  petSpeech: PetSpeechState = createPetSpeechState();
  autoSelectSkills = false;
  autoSelectChests = false;
  autoSelectDeity = false;
  difficulty!: DifficultyConfig;
  mapBounds: BattleMapBounds = DEFAULT_MAP_BOUNDS;
  monsterNavigation?: MonsterChaseNavigation;
  waveState!: WaveSpawnerState;
  phase: BattlePhase = 'running';
  elapsedMs = 0;
  deathTimerMs = 0;
  victoryGraceMs: number | null = null;
  lootUntilMs: number | null = null;
  invulnMs = 0;
  hitFlashMs = 0;
  attackAnimMs = 0;
  castAnimMs = 0;
  castElement: string | undefined;
  // 玩家位置與移動
  playerX: number = DEFAULT_MAP_BOUNDS.spawnX;
  playerY: number = DEFAULT_MAP_BOUNDS.spawnY;
  playerVx = 0;
  playerVy = 0;
  facingX = 1;
  facingY = 0;
  aimX = 1;
  aimY = 0;
  moving = false;
  stillTimeSec = 0;
  dead = false;
  // 玩家生命、護盾、等級與經驗
  hp = 100;
  shield = 0;
  level = 1;
  exp = 0;
  expNext = expRequiredForLevel(1);
  pendingLevelUps = 0;
  bankedLevels = 0;
  bankedChestCosts: number[] = [];
  revivesUsed = 0;
  // 再生與流血吸血計時
  regen5TimerSec = REGEN5_INTERVAL_SEC;
  bleedHealResetSec = 0;
  bleedHealLeft = 0;
  lastMeatAtSec = 0;
  // 角色局外累計經驗（對齊 Iw charExp）
  charBaseExpGained = 0;
  charJobExpGained = 0;
  charTrackBaseLevel = 1;
  charJobProgress: LevelProgress = { level: 1, exp: 0 };
  charJobLimit: number = JOB_LEVEL_CAP[1];
  charJobStageCap = Infinity;
  charJobDecay = 0.1;
  // 屬性、衍生威力、配置
  stats!: BattlePlayerState['stats'];
  derived!: BattleDerivedPower;
  loadout!: BattleLoadoutSummary;
  playerBaseSpeed = 140;
  hookState: TalentHookRuntimeState = createTalentHookRuntimeState();
  readonly bossAttacks = new BossAttackController();
  /** 本局不重複掉落寵物蛋之寵物 ID 集合（對齊 `main-B5fPZH1M.js` `@539257` `this.noEgg = new Set(U_())`）。 */
  noEgg = new Set<string>();
  // 技能、被動、局內道具、臨時增益
  skills: RuntimeSkillSlot[] = [];
  skillSlots: string[] = [];
  passives: Record<string, PassiveProgress> = {};
  passiveRanks: Record<string, number> = {};
  /** 原作 `kp.slots`：每格最多一件道具。 */
  runItemSlots: RuntimeRunItemSlots = new Map();
  buffs: RuntimeBuff[] = [];
  /** 擴充模式：玩家進行中的異常狀態（非擴充模式始終為空）。 */
  playerStatuses: {
    id: ExpandedStatusId;
    remainingSec: number;
    durationSec: number;
    tickAccSec: number;
    stacks: number;
  }[] = [];
  /** 擴充模式：硬控結束或受擊解除後的同狀態免疫倒數（ms）。 */
  playerStatusImmunityMs: Partial<Record<ExpandedStatusId, number>> = {};
  /** 擴充模式（E4）：本局天地樹果釀是否已觸發（每局一次）。 */
  yggdrasilBrewUsed = false;
  // 選卡與成就 perk 剩餘次數
  perksLeft: Record<PerkId, number> = {
    reroll: 0,
    reroll_card: 0,
    banish: 0,
    banish_up: 0,
    focus: 0,
  };
  banishedIds = new Set<string>();
  focusedIds = new Set<string>();
  pendingPicker: BattlePickerState | null = null;
  pendingChestCost = 0;
  /** 目前開啟的寶箱的品質加成（詛咒寶箱為 1）。重抽沿用，續玩後歸零。 */
  pendingChestBoost = 0;
  skillDeityPending = false;
  // 實體清單與遞增 ID
  nextEntityId = 1;
  readonly monsters: RuntimeMonster[] = [];
  readonly monstersById = new Map<number, RuntimeMonster>();
  readonly frostCoffinBursts: FrostCoffinBurst[] = [];
  projectiles: RuntimeProjectile[] = [];
  zones: RuntimeZone[] = [];
  pickups: RuntimePickup[] = [];
  scheduled: ScheduledAction[] = [];
  readonly dueActions: ScheduledAction[] = [];
  readonly atomAreaTargets: RuntimeMonster[][] = [[]];
  atomAreaDepth = 0;
  readonly provokedUntil = new Map<number, number>();
  ruwachHealUntil = 0;
  ruwachHealCount = 0;
  bastion: ActiveBastion | null = null;
  yggdrasil: (SkillPoint & { readonly expiresMs: number }) | null = null;
  deityDash: { readonly effect: DeityDash; ageMs: number } | null = null;
  mirrorImage?: MirrorImage;
  vending: ActiveVending | null = null;
  vendingMachines: ActiveVending[] = [];
  // 連擊、擊殺與戰利品
  combo: MutableComboState = createComboState();
  kills = 0;
  bossKills = 0;
  killsByMonster: Record<string, number> = {};
  readonly incomingDamage = new IncomingDamageLog();
  damageLogMap = new Map<string, MutableDamageEntry>();
  zeny = 0;
  battlePet?: RuntimeBattlePet;
  kafra = 0;
  chestsOpened = 0;
  nextChestMessageAtMs = 0;
  lootGear: GearInstance[] = [];
  lootCards: number[] = [];
  lootEggs: number[] = [];
  lootJewels: string[] = [];
  lootBalls: number[] = [];
  mvpsDefeated: string[] = [];
  events: BattleEvent[] = [];
  /** 同一個模擬步中的冰箭術命中共用一層冰聲。 */
  coldBoltIceHitEmitted = false;
  lastIceBurstShakeMs = -Infinity;
  summary: BattleSummary | null = null;
  endless: MutableEndlessState | null = null;
  expandedContent = false;
  secondJobSkillRules = false;
  /** 本局規則於開局或讀取存檔時決定。 */
  overflowRules = true;
  /** 新局一般生成從整關怪物聯集抽（原作 mixPool）；舊續玩與舊重播缺少旗標時沿用逐波怪物池。 */
  stageMixPoolRules = true;
  /** 新局：獸人村與迷宮改抽原作遭遇。 */
  nativeEncounterRules = false;
  /** 新局套用原作怪物縮放；舊續玩與舊重播缺少旗標時沿用滿值傷害。 */
  monsterScalingRules = true;
  /** 新局：投射物目標數＝同時瞄準的不同敵人數（原作 `Gt.fire`）。 */
  projectileTargetsRules = true;
  multiTargetRules = true;
  skillAtomsRules: false | 1 | 2 | 3 | 4 = LATEST_SKILL_ATOMS_RULES;
  stageRampRules = true;
  /** 是否執行神祇的戰鬥效果（極寒、連鎖閃電、靈魂充能）；舊續玩與舊重播為 false。 */
  deityCombatRules = true;
  /** 聖靈召喚神祇累積的靈魂充能層數，下次施放時轉為追加目標並清空。 */
  soulCharge = 0;
  soulChargeAppliedAtMs = 0;
  /** 是否套用「首領不是必掉裝備」的機率上限；舊續玩與舊重播為 false。 */
  bossLootRules = true;
  /** 依新局、快照或重播版本決定一般裝備池。 */
  affixPoolRules: 1 | 2 | undefined = 2;
  /** 新局使用有效等級詞綴，舊局依存檔版本決定。 */
  skillLevelAffixRules = true;
  /** 新局一般掉落使用 T1～T7 詞綴階級；舊續玩與舊重播為 false。 */
  affixTierRules = true;
  /** 新局掉落帶裝備效果；舊續玩與舊重播為 false。 */
  gearEffectRules: false | 1 | 2 = false;
  /** 已穿戴裝備提供的效果 ID（去重）。 */
  gearEffectIds: readonly string[] = [];
  /** 開局從鎖定配裝合併的觸發效果。續玩重新推導，不接受外部技能定義。 */
  gearTriggers: readonly import('../equipment/gear-effects/gear-triggers').EquippedTrigger[] = [];
  /** 效果的冷卻、計時、計數與累計觸發次數。 */
  gearEffectState: GearEffectState = createGearEffectState();
  /** 新局的入場裝備供續玩及重播重用。 */
  affixLoadout?: NonNullable<RunSnapshotV1['affixLoadout']>;
  /** 是否讓原作 0 傷害技能不套用 14 點退回傷害；舊續玩與舊重播為 false。 */
  zeroDamageSkillRules = true;
  deadTargetMultiHitRules = true;
  readonly incomingBoltDamage = new WeakMap<RuntimeMonster, number>();
  /** 開局時鎖定新制裝備及其詞條和孔位。 */
  forgeLoadout?: NonNullable<RunSnapshotV1['forgeLoadout']>;
  storyActor?: BattleMonsterState;
  cheat?: RunCheatState;
  /** 查詢仍登記在場的召喚物。已銷毀的 ID 不會重用。 */
  readonly findBossMinion = (id: number): RuntimeMonster | undefined => this.monstersById.get(id);
  /** 計數場上活著的一般怪物，或指定首領召喚的活怪。 */
  readonly countBossMinions = (owner?: RuntimeMonster): number => {
    let count = 0;
    for (const unit of this.monsters) {
      if (!unit.dead && (owner ? unit.summonerId === owner.id : unit.tier === MonsterTier.Normal)) count++;
    }
    return count;
  };

  /** 新版只從寶箱池重抽。舊續玩與舊重播沿用原規則。 */
  get chestRerollRules(): boolean {
    return this.config.chestRerollRules !== false;
  }
}
