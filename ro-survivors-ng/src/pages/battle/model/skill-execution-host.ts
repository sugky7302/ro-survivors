import type { FalconTiming } from './falcon-timing';
import type { BattleBossArea, BattleBossAreaFx, BattleCastVisual, BattlePlayerStats, BattleSkillModDelta, BattleSkillUpgradeEntry, DamageNumberSeries } from './battle-state';
import type { ActiveBuffSnapshot } from './damage-pipeline';
import type { SkillHitFlags } from '@entities/skill';
import type { BattleDerivedPower } from './player-init';

/** 保存地面技能的詠唱起點及命中中心，釋放與回音共用。 */
export interface SkillGroundCast {
  readonly origin: { readonly x: number; readonly y: number };
  readonly area: NonNullable<BattleCastVisual['area']>;
}

/** 儲存一次回音，以便不同施放交錯執行。 */
export interface PendingSkillEcho {
  remainingMs: number;
  readonly aimX: number;
  readonly aimY: number;
  readonly groundCast?: SkillGroundCast;
  readonly copyIndex: 1 | 2 | 3;
}

/** 把發動時的倍率與額外回音標記帶到實際命中。 */
export interface SkillHitContext {
  readonly attackMultiplier?: number;
  readonly extraEcho?: true;
  /** 增發命中可傷害怪物，但不增加裝備觸發次數。 */
  readonly suppressEquipmentProcs?: true;
}

/** 內部可變主動技能槽位執行期資料 */
export interface RuntimeSkillSlot {
  readonly id: string;
  readonly isBasic: boolean;
  /** 局內升級階級，對應原作 rank。 */
  level: number;
  cooldownMs: number;
  maxCooldownMs: number;
  castingMs: number;
  castingTotalMs: number;
  groundCast?: SkillGroundCast | null;
  echoGroundCast?: SkillGroundCast;
  echoDelayMs: number;
  /** 新規則可同時等待多個回音。 */
  echoes?: PendingSkillEcho[];
  echoAimX: number;
  echoAimY: number;
  mods: BattleSkillModDelta;
  history: BattleSkillUpgradeEntry[];
  casts: number;
}

/** 供技能執行器讀取的精簡怪物目標描述 */
export interface SkillTargetRef {
  readonly id: number;
  readonly defId: string;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly incomingBoltDamage?: number;
  readonly isBoss: boolean;
  readonly isElite: boolean;
  readonly dead: boolean;
}

/** 技能施放時回調給主模擬器的純動作介面（新增鉤子均為選用，維持向後相容） */
export interface SkillExecutionHost {
  readonly playerX: number;
  readonly playerY: number;
  readonly playerHp: number;
  readonly playerMaxHp: number;
  readonly facingX: number;
  readonly facingY: number;
  readonly aimX: number;
  readonly aimY: number;
  readonly stats: BattlePlayerStats;
  readonly derived: BattleDerivedPower;
  readonly buffs: ActiveBuffSnapshot;
  readonly easyMode: boolean;
  /** 開始執行技能時的模擬時間，供浮字判斷多段施放何時結束。 */
  readonly elapsedMs?: number;
  /** 只有新版一般出征可執行擴充的二轉技能。 */
  readonly secondJobSkillRules?: boolean;
  /** 缺少或為 false 時沿用既有冷卻和回音流程。 */
  readonly overflowRules?: boolean;
  /** 缺少或為 false 時不執行神祇的戰鬥效果（連鎖閃電、靈魂充能）。 */
  readonly deityCombatRules?: boolean;
  /** 缺少或為 false 時，dmgBase 0 的技能沿用舊版 14 點基礎傷害。 */
  readonly zeroDamageSkillRules?: boolean;
  readonly deadTargetMultiHitRules?: boolean;
  /** 新局：投射物的目標數是同時瞄準的不同敵人數（原作 `Gt.fire`）；缺少或為 false 時沿用單一瞄準方向。 */
  readonly projectileTargetsRules?: boolean;
  readonly rng: () => number;

  /** 先篩選玩家射程，再依優先層級選目標。同層選較近者。 */
  findNearestEnemy(maxRange: number): SkillTargetRef | null;
  findEnemyById?(targetId: number): SkillTargetRef | null;
  /** 在同一次施放內保留死亡目標的最後位置。 */
  trackEnemy?(targetId: number): (() => SkillTargetRef) | undefined;
  /** 預留元素箭的約略傷害，回傳落地時釋放預留的函式。 */
  reserveBoltDamage?(targetId: number, amount: number): (() => void) | undefined;
  echoDamageNumber?(series: DamageNumberSeries, targetId: number): void;
  /** 起飛視覺與技能傷害由同一時序驅動。 */
  launchFalcon?(target: Pick<SkillTargetRef, 'id' | 'x' | 'y'>, timing: FalconTiming): void;
  /** 依優先層級與同層距離填滿射程內的目標名額。 */
  findNearestEnemies(count: number, maxRange: number): SkillTargetRef[];
  /** 純範圍命中沿用場上順序。有目標名額的技能可依優先層級排序。 */
  findEnemiesInRadius(x: number, y: number, radius: number, order?: 'priority'): SkillTargetRef[];
  /** 按優先層級，以固定種子的戰鬥亂數抽取不同的射程內目標。 */
  findRandomEnemies(count: number, maxRange: number): SkillTargetRef[];

  dealDirectDamage(params: {
    readonly hitContext?: SkillHitContext;
    readonly targetId: number;
    readonly rawDamage: number;
    readonly skillId: string;
    readonly part?: string;
    readonly numberSeries?: DamageNumberSeries;
    readonly finalDamage?: boolean;
    /** 保留即時傷害，將命中音效與視覺回饋延後。 */
    readonly feedbackDelayMs?: number;
    readonly isBasic: boolean;
    readonly element: string;
    readonly hitFlags?: SkillHitFlags;
    readonly fromX: number;
    readonly fromY: number;
  }): void;

  /** 加入實體投射物，從發射後的模擬步開始移動及碰撞。 */
  spawnProjectile(params: {
    readonly hitContext?: SkillHitContext;
    readonly skillId: string;
    readonly isBasic: boolean;
    readonly x: number;
    readonly y: number;
    readonly vx: number;
    readonly vy: number;
    readonly radius: number;
    readonly ttlMs: number;
    readonly pierce: number;
    readonly rawDamage: number;
    readonly element: string;
    readonly fx: string;
    readonly hitFlags?: SkillHitFlags;
    /** 一次盾擊以首面盾牌播放發射及消失回饋。 */
    readonly leadShield?: boolean;
    readonly returning?: boolean;
  }): void;

  spawnZone(params: {
    readonly hitContext?: SkillHitContext;
    readonly skillId: string;
    readonly kind: 'aoe' | 'ground' | 'aura' | 'orbit' | 'totem' | 'wall';
    readonly x: number;
    readonly y: number;
    readonly radius: number;
    readonly ttlMs: number;
    readonly tickMs: number;
    /** 從區域建立到首次判定的時間。省略時在首幀判定。 */
    readonly firstTickMs?: number;
    /** 設定後每次只鎖定一名有效目標，並在此延遲後確認命中。 */
    readonly nearestTargetDelayMs?: number;
    /** 設定後僅在目標踏入觸發半徑時消耗一次。 */
    readonly trapTriggers?: number;
    readonly rawDamagePerTick: number;
    readonly healPerTick?: number;
    readonly element: string;
    readonly fx: string;
    readonly hitFlags?: SkillHitFlags;
    readonly orbitAngle?: number;
    readonly orbitRadius?: number;
    readonly orbitSpeed?: number;
    readonly sightPulse?: { readonly radius: number; readonly damage: number };
    readonly wallSpin?: { readonly x: number; readonly y: number; readonly speed: number };
  }): void;

  applyBuff(id: string, value: number, durationMs: number, stacks?: number): void;
  healPlayer(amount: number): void;
  grantShield(amount: number): void;
  emitSkillCast(skillId: string, dirX: number, dirY: number, isCast: boolean): void;
  /** 在自然施放排入兩次以上回音時，回報該次施放的總次數。 */
  emitMultiCast?(count: 3 | 4): void;
  emitFx(x: number, y: number, radius: number, fx: string, durationMs?: number, target?: SkillPoint): void;
  emitSfx(sound: string, volume?: number, limit?: number): void;
  emitAreaFx?(area: BattleBossArea, style: BattleBossAreaFx): void;
  scheduleAction(delayMs: number, fn: () => void): void;

  // 選用進階回調（供 Steal Coin / Greed / Grand Cross / Signum Crucis / Detecting / Vending / ha.cast 接線）
  grantZeny?(amount: number): void;
  consumeSelfHp?(amount: number): void;
  applySignum?(targetId: number, value: number, durationSec: number, burst: number): void;
  applyDetectMark?(targetId: number, value: number, durationSec: number): void;
  applyVendMark?(targetId: number, durationSec: number): void;
  onSkillCastComplete?(skillId: string): void;
  sharedSkillUpgrades?(slot: RuntimeSkillSlot): SkillUpgrades;
  deityRank?(skillId: string): number;
  /** 讀取並清空聖靈召喚的靈魂充能，回傳本次可追加的目標數。 */
  takeSoulCharge?(): number;
  readPlayerPosition?(): { readonly x: number; readonly y: number };
  readBuff?(id: string): number;
  spendBuff?(id: string): boolean;
  chainProvoked?(radius: number, durationMs: number): void;
  castFrostDiverBolt?(targetId: number): void;
  applyDeityStatus?(targetId: number, skillId: string, flags: SkillHitFlags, x: number, y: number): void;
  stepBehind?(target: SkillTargetRef): SkillPoint;
  startDeityDash?(dash: DeityDash): boolean;
  freeDeityCast?(skillId: string): void;
  raiseBastion?(amount: number, durationMs: number): void;
  plantYggdrasil?(durationMs: number): void;
  applyArcanePull?(point: { readonly x: number; readonly y: number }, radius: number, mark: number, power: number): void;
  startVending?(vending: Vending): void;
  extraSkillCooldownMs?(skillId: string): number;
}

/** 建立只供浮字辨識的一次施放標記，不新增模擬排程。 */
export function createDamageNumberSeries(host: SkillExecutionHost, lastHitMs: number): DamageNumberSeries {
  return { endsAtMs: (host.elapsedMs ?? 0) + lastHitMs };
}

export interface SkillUpgrades {
  readonly gearLevel?: import('./battle-state').BattleSkillLevelBreakdown;
  readonly rank: number;
  readonly up: BattleSkillModDelta;
}


export interface SkillPoint {
  readonly x: number;
  readonly y: number;
}

export interface DeityDash {
  readonly dirX: number;
  readonly dirY: number;
  readonly distance: number;
  readonly durationMs: number;
  onAdvance?(position: SkillPoint): void;
  onLand(position: SkillPoint): void;
}

export interface Vending extends SkillPoint {
  readonly deity: boolean;
  readonly blastRadius: number;
  readonly lureRadius: number;
  readonly targetCount: number;
  readonly durationMs: number;
  readonly damage: number;
  readonly hitFlags: SkillHitFlags;
  readonly marked: boolean;
  readonly doubleChance: number;
}
