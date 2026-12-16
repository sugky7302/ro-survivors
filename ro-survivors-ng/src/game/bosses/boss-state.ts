import type { ActionEvent, ActionTimeline } from '@engine';
import type { MonsterSummonSpec } from '../monsters/monster-behaviors.rules';
import type { BossProgram, BossTimelineStep, BossTreePhase } from '../monsters/boss-trees.schema';
import type { ExpandedStatusId } from '../combat/status-effects/status-effect.constants';
import type { BattleBossArea } from '../events/combat';
import type { BattleBossAttackTelegraph, BattleBossBlade, BattleBossTrace, BattleBossZone } from './telegraph';
import type { BattleEvent } from '../events/battle-event';
import type { BattleMapBounds } from '../runtime/battle-input';
import { createMulberry32, type RandomStream as BattleRandom } from '@engine';
import type { RuntimeMonster } from '../spawning/wave-spawner';
import type { PersistentArea, Point } from './cast';
import type { FestivalPeer, FestivalRuntime } from '../modes/festival';
import type { KoboldRuntime } from './kobold-encounter-runtime';
import type { GoblinRuntime } from './goblin-encounter-runtime';
import type { BossTreeState, DirectTreeSelector } from './behavior-tree';
import type { BossAtomTask } from './boss-atom-queue';
import type { BossTreeSnapshot } from './boss-tree-snapshot';
import type { GoblinThrone } from './goblin_throne/encounter';
import type { GeffenCombatHost } from './geffen/geffen-encounter';
import type { MoonBell } from './moon-bell';

/** 提供首領招式目前的戰況。命中可附帶發起該次排程的招式名稱。 */
export interface BossAttackHost {
  readonly nowMs: number;
  readonly bounds: BattleMapBounds;
  readonly gcdMultiplier: number;
  readonly cadence: number;
  readonly bossPhaseRules?: 1;
  readonly huntVersion?: 1 | 2;
  readonly allowSummons: boolean;
  readonly endless: boolean;
  readonly allowFieldOnlyAttacks?: boolean;
  readonly fieldStageId?: string;
  readonly playerStillMs?: number;
  readonly floorStartedMs?: number;
  /** 指定來源時只計算該來源尚存的隨從。 */
  countMinions?(owner?: RuntimeMonster): number;
  /** 目標消失時回傳空值，招式可改用施放時的座標。 */
  target(): Point | undefined;
  /** 只在玩家離開原本覆蓋自己的傷害預警時嘗試反擊，冷卻中不消耗施法資格。 */
  dodgeCounter?(claimCounter: () => boolean): void;
  /** 將玩家牽引至本次結算的位置。 */
  pullPlayer?(point: Point): void;
  /** 回報實際命中或最終擊殺。未造成傷害時不回報事件。 */
  hurt(damage: number, trueDamage?: boolean, source?: RuntimeMonster, skillKey?: string, claimCounter?: () => boolean):
    typeof ActionEvent.OnHit | typeof ActionEvent.OnKill | void;
  /** 依指定機率對玩家施加狀態。 */
  /** 首領的無傷害沉默不受擴充內容開關影響。 */
  silencePlayer?(durationMs: number): void;
  /** 讓 source 回復附近受傷最重的指定同伴（含自己）。 */
  healAlly?(source: RuntimeMonster, targets: readonly string[], radius: number, ratio: number): void;
  /** 時間暫停：讓玩家無法行動指定時間；已有護盾或免疫時由主機決定是否略過。 */
  stopPlayerTime?(durationMs: number): void;
  inflictPlayerStatus?(statusId: ExpandedStatusId, chance: number): void;
  readonly geffen?: GeffenCombatHost;
  readonly startThroneClock?: () => void;
  /** 召喚月鈴守衛，若場地拒絕召喚則回傳空值。 */
  spawnBellGuardian(point: Point): RuntimeMonster | undefined;
  /** 依呼叫順序送出戰鬥事件。 */
  emit(event: BattleEvent): void;
  /** 嘗試在指定位置召喚魔物，回傳是否成功。 */
  spawn(defId: string, x: number, y: number): boolean;
}

/** 保存預警的絕對截止時間，供畫面換算剩餘時間。 */
type Warning = Omit<BattleBossAttackTelegraph, 'remainingMs'> & BattleBossArea & { readonly endsAt: number };

/** 記錄牽引已結算的時間，避免重複移動玩家。 */
type Zone = Omit<BattleBossZone, 'remainingMs'> & {
  readonly endsAt: number;
  readonly pull?: PersistentArea['pull'];
  readonly slow?: number;
  pulledAt: number;
};

/** 記錄首領的移動區間。隊形移動會隨來源死亡而中止。 */
type Motion = {
  readonly from: Point;
  readonly to: Point;
  readonly start: number;
  readonly end: number;
  readonly kind: 'jump' | 'dash';
  readonly jumpHeight?: number;
  readonly source?: RuntimeMonster;
};

/** 首領的已編譯選招、時間及可保存的工作。 */
export interface TreeBinding {
  readonly state: BossTreeState;
  readonly phases: readonly BossTreePhase[];
  readonly summon?: MonsterSummonSpec;
  /** 記錄仍有待結算工作的施法，避免多段攻擊重複反擊。 */
  counteredHandles?: Set<number>;
  readonly randomByHandle: Map<number, BattleRandom>;
  geffenTier3?: true;
  festivalPeers?: Map<number, FestivalPeer>;
  spearsByHandle?: Map<number, Map<number, BattleBossBlade>>;
  bellLastTick?: number;
  readonly programs: ReadonlyMap<string, BossProgram>;
  readonly timelines?: ReadonlyMap<string, ActionTimeline<BossTimelineStep>>;
  readonly attackIndexes: ReadonlyMap<string, number>;
  readonly queue: BossAtomTask[];
  readonly compiled?: CompiledSelector;
  phaseAt: number;
  running: boolean;
  motionHandle?: number;
  flightHandle?: number;
  burrowHandle?: number;
}

/** 舊調度形狀的候選表，保留 JSON 走訪順序與各招冷卻索引。 */
export interface CompiledSelector {
  readonly order: readonly { program: BossProgram; index: number; attack: BossProgram }[];
  readonly maxRange: number;
  readonly script?: DirectTreeSelector['script'];
}

/** 單一首領的冷卻、持續效果及可選的行為樹。 */
export interface Brain {
  readonly attacks: readonly BossProgram[];
  readonly readyAt: number[];
  readonly warnings: Warning[];
  readonly zones: Zone[];
  readonly tree?: TreeBinding;
  globalReadyAt: number;
  lockedUntil: number;
  animStart: number;
  motion?: Motion;
  burrow?: { readonly until: number; readonly start: number; readonly sinkMs: number };
  fade?: { readonly start: number; readonly durationMs: number; readonly from: number; readonly to: number };
  guard?: { readonly until: number; readonly reduction: number };
  elevation: number;
  bell?: MoonBell;
  throne?: GoblinThrone;
  throneBusyUntil?: number;
  traces?: Map<number, BattleBossTrace>;
  flight?: { readonly until: number; readonly elevation: number; readonly opacity: number };
  bladeHandle?: number;
  blades?: readonly BattleBossBlade[];
  formation?: { readonly source: RuntimeMonster; readonly until: number };
  pendingFormation?: BossTreeSnapshot['formation'];
  reactiveGuard?: BossTreeSnapshot['reactiveGuard'];
  guardHitAt?: number;
}

/** 遭遇戰回呼只在當次工作內借用這些欄位。下次結算會重設來源和目標。 */
export interface EncounterFrame<Runtime> {
  monster: RuntimeMonster;
  brain: Brain;
  tree: TreeBinding;
  host: BossAttackHost;
  task: BossAtomTask;
  runtime: Runtime;
}

/** 每局獨立持有首領、共用效果與可重用的遭遇戰回呼。換局時整份替換。 */
export class BossBattleState {
  readonly brains = new WeakMap<RuntimeMonster, Brain>();
  rng = createMulberry32(0);
  nextWarning = 1;
  readonly trueDamageReadyAt = new WeakMap<RuntimeMonster, number>();
  venom?: { readonly source: RuntimeMonster; readonly handle?: number; until: number };
  inkVision?: { readonly source: RuntimeMonster; readonly until: number };
  festivalFrame?: EncounterFrame<FestivalRuntime>;
  koboldFrame?: EncounterFrame<KoboldRuntime>;
  goblinFrame?: EncounterFrame<GoblinRuntime>;

  /** 移除首領持有的效果與回呼，保留其他首領的排程。 */
  cancel(monster: RuntimeMonster): void {
    this.brains.delete(monster);
    if (this.venom?.source === monster) this.venom = undefined;
    if (this.inkVision?.source === monster) this.inkVision = undefined;
    if (this.festivalFrame?.monster === monster) this.festivalFrame = undefined;
    if (this.koboldFrame?.monster === monster) this.koboldFrame = undefined;
    if (this.goblinFrame?.monster === monster) this.goblinFrame = undefined;
  }
}
