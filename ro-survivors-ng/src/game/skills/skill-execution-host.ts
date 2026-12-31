import type { SkillAtomImpactHost, SkillHitContext, SkillProjectileSpawn, SkillTargetRef } from './skill-atom-types';
import type {
  SkillArea, SkillAreaFxKey, SkillAreaFxShape, SkillBuffs, SkillDerivedPower, SkillFalconTiming,
  SkillHitGroup, SkillPoint, SkillStats,
} from './skill-host-values';
import type { SkillHitFlags } from './skill-specs.schema';
import type { SkillLevelBreakdown, SkillModDelta, SkillUpgradeEntry } from './skill-upgrade-values';
import type { MeleeContact } from '../events/melee-contact';

export type { SkillHitContext, SkillTargetRef } from './skill-atom-types';
export type { SkillPoint } from './skill-host-values';

/** 讀取當次施放已確定的效果等級，找不到效果時採用呼叫端的缺省值。 */
export type ReadCastEffect = (key: string, fallback: number) => number;

/** 將專屬技能要讀取的數值與共用查詢交給系譜處理器。 */
export interface LineageDedicatedCastInput {
  readonly host: SkillExecutionHost;
  readonly spec: { readonly id: string; readonly radius?: number };
  readonly eff: {
    readonly dmgFactor: number;
    readonly reachFactor: number;
    readonly areaFactor: number;
  };
  readonly rawDamage: number;
  readonly hitFlags: SkillHitFlags;
  readonly ie: (key: string) => number;
  readonly durMs: (baseSec: number) => number;
  readonly areaX: number;
  readonly areaY: number;
  readonly effectValue: ReadCastEffect;
  readonly castVolume: (sound: string, relative?: number) => number;
  readonly mergeHitFlags: (base: SkillHitFlags, extra: SkillHitFlags) => SkillHitFlags;
  readonly strongestTarget: (range: number) => SkillTargetRef | undefined;
}

/** 在通用施放的固定時點套用專屬設定。未設定的階段沿用通用行為。 */
export interface SkillStandardCastRules {
  readonly selfCastingRadius?: number;
  readonly single?: {
    readonly slamFx: { readonly key: string; readonly durationMs: number };
  };
  readonly area?: {
    readonly baseRadius?: (host: SkillExecutionHost, radius: number) => number;
    readonly emitStart?: (host: SkillExecutionHost, area: SkillArea, lastWaveMs: number) => void;
    readonly hideWaveFx?: true;
  };
  readonly control?: {
    readonly hitFlags?: (effectValue: ReadCastEffect) => SkillHitFlags;
    readonly emitHit?: (host: SkillExecutionHost, target: SkillPoint) => void;
  };
  readonly projectileFormation?: {
    readonly windupMs: number;
    readonly fx: string;
    readonly previewOffset: number;
    readonly launchOffset: number;
    readonly soundRelativeVolume: number;
    readonly soundLimit: number;
  };
}

/** 保存地面技能的詠唱起點及命中中心，釋放與回音共用。 */
export interface SkillGroundCast {
  readonly origin: SkillPoint;
  readonly area: SkillArea;
}

/** 儲存一次回音，以便不同施放交錯執行。 */
export interface PendingSkillEcho {
  remainingMs: number;
  readonly aimX: number;
  readonly aimY: number;
  readonly groundCast?: SkillGroundCast;
  readonly copyIndex: 1 | 2 | 3;
}

/** 持有單局技能的冷卻、進行中詠唱與待觸發回音，可依既有快照形狀保存。 */
export interface RuntimeSkillSlot {
  readonly id: string;
  readonly isBasic: boolean;
  /** 局內升級階級，對應原作 rank。 */
  level: number;
  cooldownMs: number;
  maxCooldownMs: number;
  retrying?: boolean;
  /** 局內剛選到的新技能：第一次出手不先走完動作與冷卻，只跑詠唱。 */
  readyOnLearn?: boolean;
  castingMs: number;
  castingTotalMs: number;
  /** 三段時間分開保存，公開冷卻僅用來顯示剩餘間隔。 */
  phases?: ExpeditionClock;
  groundCast?: SkillGroundCast | null;
  echoGroundCast?: SkillGroundCast;
  echoDelayMs: number;
  /** 新規則可同時等待多個回音。 */
  echoes?: PendingSkillEcho[];
  echoAimX: number;
  echoAimY: number;
  mods: SkillModDelta;
  history: SkillUpgradeEntry[];
  /** 由局內卡片歷程還原，避免每次命中都掃描升級紀錄。 */
  splitOnHit?: boolean;
  casts: number;
}

/** 提供施放時的唯讀數值，以及依序執行的戰鬥命令。選用命令由局內規則決定。 */
export interface SkillExecutionHost {
  readonly ownedSkills?: readonly RuntimeSkillSlot[];
  readonly playerX: number;
  readonly playerY: number;
  readonly playerHp: number;
  readonly playerMaxHp: number;
  readonly facingX: number;
  readonly facingY: number;
  readonly aimX: number;
  readonly aimY: number;
  /** 轉換箭術專用的無天賦數值，同一輪屬性更新共用。 */
  readonly convertedBoltPower?: { readonly stats: SkillStats; readonly derived: SkillDerivedPower };
  readonly stats: SkillStats;
  readonly derived: SkillDerivedPower;
  readonly buffs: SkillBuffs;
  readonly easyMode: boolean;
  /** 開始執行技能時的模擬時間，供浮字判斷多段施放何時結束。 */
  readonly elapsedMs?: number;
  /** 只有新版一般出征可執行擴充的二轉技能。 */
  readonly secondJobSkillRules?: boolean;
  /** 缺少或為 false 時沿用既有冷卻和回音流程。 */
  readonly overflowRules?: boolean;
  readonly expeditionAgi?: number;
  /** 僅訓練場需要追蹤複製傷害的來源。 */
  readonly traceHits?: boolean;
  /** 缺少或為 false 時不執行神祇的戰鬥效果（連鎖閃電、靈魂充能）。 */
  readonly deityCombatRules?: boolean;
  /** 缺少或為 false 時，dmgBase 0 的技能沿用舊版 14 點基礎傷害。 */
  readonly zeroDamageSkillRules?: boolean;
  /** 啟用流星墜落在目標不足時的遞減追擊。 */
  readonly starSkillRules?: boolean;
  readonly deadTargetMultiHitRules?: boolean;
  /** 新局：投射物的目標數是同時瞄準的不同敵人數（原作 `Gt.fire`）；缺少或為 false 時沿用單一瞄準方向。 */
  readonly projectileTargetsRules?: boolean;
  /** 啟用標準多目標技能的獨立目標數加成。舊局省略或關閉。 */
  readonly multiTargetRules?: boolean;
  /** 2.6.0 戰鬥平衡規則：地面技能全範圍命中與捨命攻擊新係數。 */
  readonly combatBalanceRules?: boolean;
  /** 新局提供可續玩的原子排程介面。 */
  readonly skillAtoms?: SkillAtomImpactHost;
  /** 版本決定本局可執行哪些原子程式。 */
  readonly skillAtomsRules?: 1 | 2 | 3 | 4;
  /** 延遲命中須保存目前武器或回音的來源旗標。 */
  readonly skillHitContext?: SkillHitContext;
  /** 單次直接近戰施放的呈現資料，僅由共用接觸入口提供。 */
  readonly meleeContact?: MeleeContact;
  /** 啟用狂擊武器接觸資料，讓盾在落槌時立起。 */
  readonly ironwallBash?: true;
  /** 局內已選連動且雙技能可用時，依火圈涵蓋數選取狂擊目標。 */
  readonly gunpowderBashTargets?: SkillExecutionHost['findNearestEnemies'];
  /** 需要辨別自然冰箭的命中批次時才開啟。 */
  readonly trackWizardColdBolt?: true;
  /** 自然火箭完成詠唱時通知第二頁。不接收回音與追加施放。 */
  onWizardFireBoltCast?(target: SkillTargetRef, castIndex: number): void;
  readonly rng: () => number;
  /** 開發試玩的自然施放替換。回傳未定義時照常施放。 */
  castTrialSkill?(slot: RuntimeSkillSlot, host: SkillExecutionHost): boolean | undefined;
  /** 登記自然普攻，並在匠擊就緒時回傳本擊的半徑倍率。 */
  registerArtisanAttack?(): number | undefined;

  /** 先篩選玩家射程，再依優先層級選目標。同層選較近者。 */
  findNearestEnemy(maxRange: number): SkillTargetRef | null;
  findEnemyById?(targetId: number): SkillTargetRef | null;
  /** 在同一次施放內保留死亡目標的最後位置。 */
  trackEnemy?(targetId: number): (() => SkillTargetRef) | undefined;
  /** 預留元素箭的約略傷害，回傳落地時釋放預留的函式。 */
  reserveBoltDamage?(targetId: number, amount: number): (() => void) | undefined;
  /** 將二連矢的原生箭組併入本輪連發。每次自然施放或命中連接須使用新的群組。 */
  doubleStrafeSeries?(pair: SkillHitGroup): SkillHitGroup;
  /** 以既有群組收尾傳遞至死亡目標的浮字。此命令不造成傷害。 */
  echoDamageNumber?(series: SkillHitGroup, targetId: number): void;
  /** 起飛視覺與技能傷害由同一時序驅動。 */
  launchFalcon?(target: Pick<SkillTargetRef, 'id' | 'x' | 'y'>, timing: SkillFalconTiming): void;
  /** 依優先層級與同層距離填滿射程內的目標名額。 */
  findNearestEnemies(count: number, maxRange: number): SkillTargetRef[];
  /** 純範圍命中沿用場上順序。有目標名額的技能可依優先層級排序。 */
  findEnemiesInRadius(x: number, y: number, radius: number, order?: 'priority'): SkillTargetRef[];
  /** 按優先層級，以固定種子的戰鬥亂數抽取不同的射程內目標。 */
  findRandomEnemies(count: number, maxRange: number): SkillTargetRef[];

  /** 立刻依戰鬥規則結算命中，可延後呈現並沿用同一命中群組。 */
  dealDirectDamage(params: {
    readonly skillAtom?: true;
    readonly hitContext?: SkillHitContext;
    readonly targetId: number;
    readonly rawDamage: number;
    readonly skillId: string;
    readonly part?: string;
    readonly numberSeries?: SkillHitGroup;
    readonly finalDamage?: boolean;
    /** 保留即時傷害，將命中音效與視覺回饋延後。 */
    readonly feedbackDelayMs?: number;
    readonly meleeContact?: MeleeContact;
    readonly isBasic: boolean;
    readonly element: string;
    readonly hitFlags?: SkillHitFlags;
    readonly fromX: number;
    readonly fromY: number;
  }): void;

  /** 加入實體投射物，從發射後的模擬步開始移動及碰撞。 */
  spawnProjectile(params: SkillProjectileSpawn): void;

  /** 建立場上區域，由戰場排定首次命中與後續脈衝。 */
  spawnZone(params: SkillArea & {
    readonly hitContext?: SkillHitContext;
    readonly skillId: string;
    readonly kind: 'aoe' | 'ground' | 'aura' | 'orbit' | 'totem' | 'wall';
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
  }): void;

  applyBuff(id: string, value: number, durationMs: number, stacks?: number): void;
  healPlayer(amount: number): void;
  grantShield(amount: number): void;
  emitSkillCast(skillId: string, dirX: number, dirY: number, isCast: boolean, melee?: MeleeContact): void;
  /** 在自然施放排入兩次以上回音時，回報該次施放的總次數。 */
  emitMultiCast?(count: 3 | 4): void;
  emitFx(x: number, y: number, radius: number, fx: string, durationMs?: number, target?: SkillPoint, deferredMelee?: MeleeContact): void;
  emitSfx(sound: string, volume?: number, limit?: number, deferredMelee?: MeleeContact): void;
  /** 發出地面特效，不影響區域判定或傷害。 */
  emitAreaFx?(area: SkillAreaFxShape, style: SkillAreaFxKey): void;
  scheduleAction(delayMs: number, fn: () => void): void;

  // 選用進階回調（供 Steal Coin / Greed / Grand Cross / Signum Crucis / Detecting / Vending / ha.cast 接線）
  grantZeny?(amount: number): void;
  consumeSelfHp?(amount: number): void;
  applySignum?(targetId: number, value: number, durationSec: number, burst: number): void;
  applyDetectMark?(targetId: number, value: number, durationSec: number): void;
  applyVendMark?(targetId: number, durationSec: number): void;
  /** 依來源槽結算局內卡片。冰霜轉換跳過施放天賦。 */
  onSkillCastComplete?(skillId: string, convertedBolt?: boolean): void;
  sharedSkillUpgrades?(slot: RuntimeSkillSlot): SkillUpgrades;
  readPlayerPosition?(): { readonly x: number; readonly y: number };
  readBuff?(id: string): number;
  spendBuff?(id: string): boolean;
  applyHitStatus?(targetId: number, skillId: string, flags: SkillHitFlags, x: number, y: number): void;
  startSkillDash?(dash: SkillDash): boolean;
  applyArcanePull?(point: { readonly x: number; readonly y: number }, radius: number, power: number): void;
  startVending?(vending: Vending): void;
  /** 已有存活分身時拒絕施放，避免消耗冷卻。 */
  summonMirror?(hp: number, durationMs: number): boolean;
  extraSkillCooldownMs?(skillId: string): number;
}

/** 建立只供浮字辨識的一次施放標記，不新增模擬排程。 */
export function createDamageNumberSeries(host: SkillExecutionHost, lastHitMs: number): SkillHitGroup {
  return { endsAtMs: (host.elapsedMs ?? 0) + lastHitMs };
}

/** 回傳共享升級後的有效等級與增量，並提供裝備等級明細。 */
export interface SkillUpgrades {
  readonly gearLevel?: SkillLevelBreakdown;
  readonly rank: number;
  readonly up: SkillModDelta;
}

/** 指定突進路線與回呼。戰場接受突進後才通知技能位移或抵達。 */
export interface SkillDash {
  readonly dirX: number;
  readonly dirY: number;
  readonly distance: number;
  readonly durationMs: number;
  onAdvance?(position: SkillPoint): void;
  onLand(position: SkillPoint): void;
}

/** 保存叫賣機啟用時的強度、觸發範圍及命中效果。 */
export interface Vending extends SkillPoint {
  readonly blastRadius: number;
  readonly lureRadius: number;
  readonly targetCount: number;
  readonly durationMs: number;
  readonly damage: number;
  readonly hitFlags: SkillHitFlags;
  readonly marked: boolean;
  readonly doubleChance: number;
}

/** 出征存檔內的可變剩餘時間。未學習的欄位不建立計時器。 */
export interface ExpeditionClock {
  id: string;
  castMs: number;
  actionMs: number;
  cooldownMs: number;
  retryMs?: number;
}

/** 只有玩家自然詠唱可以驅動巫師天賦。 */
export function isNaturalWizardCast(context: SkillHitContext | undefined): boolean {
  return !context?.copy && !context?.extraEcho && !context?.triggerOrigin && !context?.convertedBolt &&
    !context?.suppressEquipmentProcs;
}
