import {
  bossTreeDefinition, planMonsterSplit, MONSTER_SUMMON_SPECS, MonsterTier,
  type BossProgram, type BossProgramNode, type BossTreeAction, type BossTreeCondition, type BossTreeDefinition,
  type BossTreeNode, type BossTreePhase, type MonsterSummonSpec,
} from '@entities/monster';
import type { RunSnapshotV1 } from '@entities/run-session';
import type { ExpandedStatusId } from '@entities/status-effect';
import type { BattleBossArea, BattleBossAttackTelegraph, BattleBossBlade, BattleBossTrace, BattleBossTraceArea, BattleBossZone, BattleEvent, BattleMapBounds, BattleMonsterState } from '../battle-state';
import { createMulberry32, type BattleRandom } from '../deterministic-rng';
import { connectedWalkablePoints, groundChargeDistance, hasWalkableLine, nearestWalkablePoint, sweepGroundMotion } from '../nearest-walkable';
import { nonNegativeNumber, snapshotRecord } from '../pyramid-snapshot';
import { isShamanCaster, isTideElite, type RuntimeMonster } from '../spawning/wave-spawner';
import { BOSS_CAST_SOUNDS, bossAttackDefinitions, bossPhaseDefinitions, type BossAttack, type BossPhaseAttack } from './catalog';
import type { AreaImpact, BossCast, BossDamage, Factory, Impact, PersistentArea, Point } from './cast';
import { advanceFestivalJob, executeFestivalCue, festivalWoodBurst, type FestivalRuntime } from './festival-encounter-runtime';
import { fieldAngle, fieldCircle, fieldOffset, fieldVenomSound } from './field-encounter-atoms';
import type { PyramidCue } from './pyramid-encounter-queue';
import type { FestivalJob } from './festival-encounter-queue';
import { koboldCircle, koboldLine } from './kobold-encounter-atoms';
import type { KoboldJob } from './kobold-encounter-queue';
import { advanceKoboldJob, executeKoboldCue, type KoboldRuntime } from './kobold-encounter-runtime';
import { advanceGoblinJob, goblinBeforeHit, goblinAfterHit, type GoblinRuntime } from './goblin-encounter-runtime';
import type { GoblinJob } from './goblin-encounter-queue';
import { advanceInkJob, inkEyesHit, type InkRuntime } from './ink-encounter-atoms';
import type { InkJob } from './ink-encounter-queue';
import { isInsideBossArea } from './geometry';
import { circle, goblinSegment, line, offset } from './goblin-attacks';
import { pyramidBossImpact } from './pyramid-attacks';
import { BossTree, BossTreeState, compileLegacySelector, TreeStatus, type BossTreeHost, type LegacyTreeSelector } from './behavior-tree';
import { bossAtomImpact, startBossProgram } from './boss-atom-executor';
import { enqueueBossAtom, type BossAtomTask } from './boss-atom-queue';
import { bossTreeSnapshotSchema, type BossDirectorSnapshot, type BossTreeSnapshot } from './boss-tree-snapshot';
import {
  advanceGoblinThrone, createGoblinThrone, goblinThroneView, holdThronePerch, restoreGoblinThrone, throneElevation, throneLandingArea, throneVolleyAreas,
  type GoblinThrone,
} from './goblin-throne';
import { GeffenEncounter, type GeffenCombatHost } from './geffen-encounter';
import {
  advanceMoonBell, captureMoonBell, MOON_BELL_RECOVERY_MS, moonBellView, restoreMoonBell, startMoonBell, type MoonBell,
} from './moon-bell';

/** 提供首領招式目前的戰況。命中可附帶發起該次排程的招式名稱。 */
interface BossAttackHost {
  readonly nowMs: number;
  readonly bounds: BattleMapBounds;
  readonly gcdMultiplier: number;
  readonly cadence: number;
  readonly allowSummons: boolean;
  readonly endless: boolean;
  readonly allowFieldOnlyAttacks?: boolean;
  readonly fieldStageId?: string;
  readonly playerStillMs?: number;
  readonly floorStartedMs?: number;
  countMinions?(owner?: RuntimeMonster): number;
  target(): Point | undefined;
  pullPlayer?(point: Point): void;
  hurt(damage: number, trueDamage?: boolean, source?: RuntimeMonster, skillKey?: string): void;
  inflictPlayerStatus?(statusId: ExpandedStatusId, chance: number): void;
  readonly geffen?: GeffenCombatHost;
  readonly startThroneClock?: () => void;
  spawnBellGuardian(point: Point): RuntimeMonster | undefined;
  emit(event: BattleEvent): void;
  spawn(defId: string, x: number, y: number): boolean;
}

type Warning = Omit<BattleBossAttackTelegraph, 'remainingMs'> & BattleBossArea & { readonly endsAt: number };
type BossView = Pick<BattleMonsterState, 'bossTelegraphs' | 'bossZones' | 'bossBurrowed' | 'bossOpacity'
  | 'bossGuardMs' | 'bossGuardHitMs' | 'bossElevation' | 'bossAttackAnimMs' | 'moonBell'
  | 'bossInkVision' | 'bossDuel' | 'bossBanner' | 'bossBlades' | 'bossTraces' | 'goblinThrone'>;
type Zone = Omit<BattleBossZone, 'remainingMs'> & {
  readonly endsAt: number;
  readonly pull?: PersistentArea['pull'];
  readonly slow?: number;
  pulledAt: number;
};
type ScheduledAction = { readonly at: number; readonly run: () => void };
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
interface TreeBinding {
  readonly state: BossTreeState;
  readonly phases: readonly BossTreePhase[];
  readonly summon?: MonsterSummonSpec;
  readonly randomByHandle: Map<number, BattleRandom>;
  geffenTier3?: true;
  festivalPeers?: Map<number, FestivalPeer>;
  spearsByHandle?: Map<number, Map<number, BattleBossBlade>>;
  bellLastTick?: number;
  readonly programs: ReadonlyMap<string, BossProgram>;
  readonly attackIndexes: ReadonlyMap<string, number>;
  readonly queue: BossAtomTask[];
  readonly compiled?: CompiledSelector;
  phaseAt: number;
  running: boolean;
  motionHandle?: number;
  flightHandle?: number;
  burrowHandle?: number;
}

/** 樹本步使用的戰況及戰鬥輸出。每個控制器重用同一份檢視。 */
interface TreeFrame {
  monster: RuntimeMonster;
  brain: Brain;
  tree: TreeBinding;
  host: BossAttackHost;
  target?: Point;
  distance: number;
  phase?: BossPhaseAttack;
  phaseIndex: number;
  canSelect: boolean;
  hold: boolean;
}

/** 載入後可重用的樹索引、模式及技能。 */
interface RegisteredBossTree {
  readonly definition: BossTreeDefinition;
  readonly tree: BossTree;
  readonly selector?: LegacyTreeSelector;
  readonly programs: ReadonlyMap<string, BossProgram>;
  readonly summon?: MonsterSummonSpec;
}

/** 舊調度形狀的候選表，保留 JSON 走訪順序與各招冷卻索引。 */
interface CompiledSelector {
  readonly order: readonly { program: BossProgram; index: number; attack: BossAttack }[];
  readonly maxRange: number;
  readonly script?: LegacyTreeSelector['script'];
}

/** 推進墨跡工作時借用的當前首領、排程與戰場。 */
interface InkFrame {
  monster: RuntimeMonster;
  brain: Brain;
  tree: TreeBinding;
  host: BossAttackHost;
  task: BossAtomTask;
  runtime: InkRuntime;
}

/** 傳球保留已選搭檔及其最後座標，搭檔死亡後也能結算。 */
interface FestivalPeer {
  readonly id: number;
  readonly point: Point;
  unit?: RuntimeMonster;
}

/** 借用目前的場地與排程來推進節慶工作。 */
interface FestivalFrame {
  monster: RuntimeMonster;
  brain: Brain;
  tree: TreeBinding;
  host: BossAttackHost;
  task: BossAtomTask;
  runtime: FestivalRuntime;
}

/** 推進犬妖招式時借用當前來源、排程與場地。 */
interface KoboldFrame {
  monster: RuntimeMonster;
  brain: Brain;
  tree: TreeBinding;
  host: BossAttackHost;
  task: BossAtomTask;
  runtime: KoboldRuntime;
}

/** 借用當下的首領、射程與技能來源，推進哥布林長時間招式。 */
interface GoblinFrame {
  monster: RuntimeMonster;
  brain: Brain;
  tree: TreeBinding;
  host: BossAttackHost;
  task: BossAtomTask;
  runtime: GoblinRuntime;
}

const registeredTrees = new Map<string, RegisteredBossTree>();
const fireTrailSprites = ['str_firehit1', 'str_firehit2', 'str_firehit3'] as const;
const groundChargeMs = 280;
const noPhases: readonly BossTreePhase[] = [];

/** 從舊版選招表移除新增葉，保留舊快照的節點索引與長度。 */
function previousTreeRoot(node: BossTreeNode, unavailable: ReadonlySet<string>): BossTreeNode {
  if (node.type === 'Selector' && node.policy === 'uniformReady') {
    return { ...node, children: node.children.filter((child) =>
      child.type !== 'Action' || child.kind !== 'Cast' || !unavailable.has(child.attack)) };
  }
  if ('children' in node) return { ...node, children: node.children.map((child) => previousTreeRoot(child, unavailable)) };
  if ('child' in node) return { ...node, child: previousTreeRoot(node.child, unavailable) };
  return node;
}

/** 按場次規則版本選用已發布的首領樹。 */
function registeredTree(id: string, rules: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16, endless: boolean, fieldStageId?: string): RegisteredBossTree | undefined {
  if (!rules || endless) return undefined;
  const definition = bossTreeDefinition(id);
  if (!definition || rules < definition.minRules ||
      (definition.fieldStageId !== undefined && definition.fieldStageId !== fieldStageId)) return undefined;
  const unavailable = definition.attacks.filter(({ minRules }) => minRules !== undefined && rules < minRules);
  const key = unavailable.length ? `${id}:${unavailable.length}` : id;
  const cached = registeredTrees.get(key);
  if (cached) return cached;
  const root = unavailable.length ? previousTreeRoot(definition.root, new Set(unavailable.map(({ id }) => id))) : definition.root;
  const tree = {
    definition, tree: new BossTree(root), selector: compileLegacySelector(root),
    programs: new Map(definition.attacks.map((program) => [program.id, program])),
    summon: MONSTER_SUMMON_SPECS.find(({ bossId }) => bossId === id),
  };
  registeredTrees.set(key, tree);
  return tree;
}

/** 單一首領的冷卻、持續效果及可選的行為樹。 */
interface Brain {
  readonly attacks: readonly BossAttack[];
  readonly phases: readonly BossPhaseAttack[];
  readonly readyAt: number[];
  readonly pending: ScheduledAction[];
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
  blades?: readonly BattleBossBlade[];
  riposte?: { readonly until: number; readonly healTo: number; readyAt: number; readonly counter: (now: number) => void };
  formation?: { readonly source: RuntimeMonster; readonly until: number };
  pendingFormation?: BossTreeSnapshot['formation'];
  reactiveGuard?: BossTreeSnapshot['reactiveGuard'];
  guardHitAt?: number;
}

function clampToMap(bounds: BattleMapBounds, point: Point): Point {
  return {
    x: Math.max(24, Math.min(bounds.width - 24, point.x)),
    y: Math.max(24, Math.min(bounds.height - 24, point.y)),
  };
}

function walkableLanding(bounds: BattleMapBounds, origin: Point, target: Point): Point {
  const point = clampToMap(bounds, target);
  const { isWalkable, width, height } = bounds;
  if (!isWalkable || isWalkable(point.x, point.y)) return point;
  const nearest = clampToMap(bounds, nearestWalkablePoint(isWalkable, width, height, point.x, point.y));
  return isWalkable(nearest.x, nearest.y) ? nearest : { x: origin.x, y: origin.y };
}

/** 將地面衝鋒限制在沿線可通過的範圍。 */
function sweepDash(bounds: BattleMapBounds, from: Point, to: Point): Point {
  return sweepGroundMotion(bounds, from, to, false);
}

function controlled(monster: RuntimeMonster): boolean {
  const { stunMs, freezeMs, petrifyMs } = monster.statuses;
  return stunMs > 0 || freezeMs > 0 || petrifyMs > 0;
}

function advanceMotion(monster: RuntimeMonster, brain: Brain, bounds: BattleMapBounds, now: number): void {
  const motion = brain.motion;
  if (!motion || now < motion.start) return;
  if (motion.source?.dead) {
    brain.motion = undefined;
    return;
  }
  const progress = Math.min(1, (now - motion.start) / (motion.end - motion.start));
  const next = clampToMap(bounds, {
    x: motion.from.x + (motion.to.x - motion.from.x) * progress,
    y: motion.from.y + (motion.to.y - motion.from.y) * progress,
  });
  // 原作跳躍可越過地形，施放時先鎖定可落地位置。
  const point = motion.kind === 'jump' ? next : sweepDash(bounds, monster, next);
  monster.x = point.x;
  monster.y = point.y;
  brain.elevation = motion.kind === 'jump' && progress < 1 ? Math.sin(Math.PI * progress) * (motion.jumpHeight ?? 110) : 0;
  if (progress === 1) brain.motion = undefined;
}

/** 依舊控制器的順序發出預警命中的素材事件。 */
function emitBossImpact(host: BossAttackHost, point: Point, radius: number, impact: Impact): void {
  if (impact.sprite) {
    const { id, ...spriteOptions } = impact.sprite;
    host.emit({ type: 'fx', ...point, radius, fx: id, sprite: id, spriteOptions });
  }
  if (impact.groundSprite) {
    const { id, ...groundSprite } = impact.groundSprite;
    host.emit({ type: 'fx', ...point, radius, fx: id, groundSprite });
  }
  if (impact.fx) {
    host.emit({ type: 'fx', ...point, radius, fx: impact.fx, strKey: impact.fx, durationMs: 400, terrainOverlay: true });
  }
  if (impact.sound) {
    host.emit({ type: 'sfx', sound: impact.sound, volume: impact.volume, limit: impact.limit });
  }
  if (impact.shake) host.emit({ type: 'shake', ...impact.shake });
}

/** 使用同一個召喚規則，保留亂數抽取、站位及音效的順序。 */
function summonBossMinions(monster: RuntimeMonster, host: BossAttackHost, spec: MonsterSummonSpec, rng: () => number): void {
  const spawns = planMonsterSplit({
    spec, originX: monster.x, originY: monster.y,
    // createRuntimeMonster 已依戰鬥時間加成 HP。
    waveTimeSec: 0, mobHpMult: 1, rng,
    clampWalkable: (x, y) => {
      const next = clampToMap(host.bounds, { x, y });
      const { isWalkable, width, height } = host.bounds;
      const point = isWalkable ? nearestWalkablePoint(isWalkable, width, height, next.x, next.y) : next;
      return [point.x, point.y];
    },
  });
  for (const spawn of spawns) {
    if (host.spawn(spawn.defId, spawn.x, spawn.y)) {
      host.emit({ type: 'fx', ...spawn, radius: 22, fx: 'fx_smoke', strKey: 'fx_smoke', terrainOverlay: true });
    }
  }
}

/** 用已保存的 ID 查詢戰場實體。測試場地可僅提供實體陣列。 */
function findEncounterUnit(host: GeffenCombatHost | undefined, id: number): RuntimeMonster | undefined {
  if (host?.enemyById) return host.enemyById(id);
  return host?.enemies.find((unit) => unit.id === id);
}

/** 同組且存活的首領可擔任這一次麻糬傳球的搭檔。 */
function findGroupPeer(monster: RuntimeMonster, host: BossAttackHost): RuntimeMonster | undefined {
  const group = monster.def.group;
  return group ? host.geffen?.enemies.find((ally) =>
    ally !== monster && !ally.dead && ally.tier !== MonsterTier.Normal && ally.def.group === group) : undefined;
}

/** 將首領面向鎖定座標。座標相同時保留原方向。 */
function facePoint(monster: RuntimeMonster, point: Point): void {
  if (point.x === monster.x && point.y === monster.y) return;
  monster.facingX = point.x - monster.x;
  monster.facingY = point.y - monster.y;
}

/** 依既有亂數及可到達範圍找出瞬移位置。 */
function blinkPoint(
  bounds: BattleMapBounds, aim: Point, rng: () => number, minRadius: number, maxRadius: number, attempts: number,
): Point {
  const { isWalkable, width, height } = bounds;
  const reachable = isWalkable && connectedWalkablePoints(isWalkable, width, height, aim.x, aim.y);
  let point = aim;
  for (let i = 0; i < attempts; i++) {
    const angle = rng() * Math.PI * 2;
    const radius = minRadius + rng() * (maxRadius - minRadius);
    const x = aim.x + Math.cos(angle) * radius;
    const y = aim.y + Math.sin(angle) * radius;
    if (x < 24 || x > width - 24 || y < 24 || y > height - 24 || (reachable && !reachable(x, y))) continue;
    point = { x, y };
    break;
  }
  return point;
}

/** 原作 $p：每隻頭目維護獨立的冷卻、施放鎖及尚未結算的招式。 */
export class BossAttackController {
  private brains = new WeakMap<RuntimeMonster, Brain>();
  private rng = createMulberry32(0);
  private nextWarning = 1;
  private nextHandle = 1;
  private treeRules: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 = 0;
  private treeFrame?: TreeFrame;
  private readonly readyTreeAttacks = new Uint8Array(16);
  private readonly treeHost: BossTreeHost;

  /** 建立可重用的行為樹接點。舊控制器的入口與效果順序相同。 */
  constructor() {
    const current = () => this.treeFrame!;
    this.treeHost = {
      get now() { return current().host.nowMs; },
      get phase() { return current().phaseIndex; },
      random: () => this.rng(),
      condition: (node) => this.treeCondition(node, current()),
      canStart: (node) => this.canStartTreeAction(node, current()),
      start: (node) => this.startTreeAction(node, current()),
      pending: (handle) => this.treeActionPending(current().tree, handle),
      cancel: (handle) => this.cancelTreeAction(current(), handle),
      holdMovement: () => { current().hold = true; },
    };
  }
  private seed = 0;
  private resumedThrones = new WeakMap<RuntimeMonster, GoblinThrone>();
  private geffen = new GeffenEncounter(sweepDash);
  private readonly groupReadyAt = new Map<string, number>();
  private trueDamageReadyAt = new WeakMap<RuntimeMonster, number>();
  private venom?: { readonly source: RuntimeMonster; readonly handle?: number; until: number };
  private inkFrame?: InkFrame;
  private festivalFrame?: FestivalFrame;
  private koboldFrame?: KoboldFrame;
  private goblinFrame?: GoblinFrame;
  private inkVision?: { readonly source: RuntimeMonster; readonly until: number };

  /** 開始新局；省略版本時用原控制器。 */
  reset(seed: number, rules: boolean | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 = false): void {
    this.brains = new WeakMap();
    this.resumedThrones = new WeakMap();
    this.seed = seed;
    this.rng = createMulberry32(seed ^ 0xb055a77a);
    this.nextWarning = 1;
    this.nextHandle = 1;
    this.treeRules = rules === true ? 16 : rules || 0;
    this.treeFrame = undefined;
    this.geffen = new GeffenEncounter(sweepDash);
    this.groupReadyAt.clear();
    this.trueDamageReadyAt = new WeakMap();
    this.venom = undefined;
    this.inkVision = undefined;
    this.inkFrame = undefined;
    this.festivalFrame = undefined;
    this.koboldFrame = undefined;
    this.goblinFrame = undefined;
  }

  /** 移除首領，連同擁有的待執行命中和預警一併釋放。 */
  cancel(monster: RuntimeMonster): void {
    this.brains.delete(monster);
    this.resumedThrones.delete(monster);
    this.geffen.cancel(monster);
    if (this.venom?.source === monster) this.venom = undefined;
    if (this.inkVision?.source === monster) this.inkVision = undefined;
    if (this.inkFrame?.monster === monster) this.inkFrame = undefined;
    if (this.festivalFrame?.monster === monster) this.festivalFrame = undefined;
    if (this.koboldFrame?.monster === monster) this.koboldFrame = undefined;
    if (this.goblinFrame?.monster === monster) this.goblinFrame = undefined;
  }

  isHidden(monster: RuntimeMonster, now: number): boolean {
    const brain = this.brains.get(monster);
    const throne = brain?.throne ?? this.resumedThrones.get(monster);
    return (brain?.burrow?.until ?? 0) > now || (brain?.flight?.until ?? 0) > now
      || Boolean(brain?.bell && !brain.bell.tolled) || Boolean(throne && throne.mode !== 'fight');
  }

  /** 保存頭目及施法者仍有效的施放鎖與招式冷卻，不保留已失效的畫面事件。 */
  snapshotPyramidBrain(monster: RuntimeMonster, now: number) {
    const brain = this.brains.get(monster);
    return {
      hitGrace: Math.max(0, (this.trueDamageReadyAt.get(monster) ?? now) - now) / 1000,
      ...(brain && {
        gcd: Math.max(0, brain.globalReadyAt - now) / 1000,
        busy: Math.max(0, brain.lockedUntil - now) / 1000,
        cooldowns: brain.attacks.map((attack, index) => ({
          skill: attack.nameKey, remaining: Math.max(0, (brain.readyAt[index] ?? now) - now) / 1000,
        })),
      }),
    };
  }

  /** 以現行招式名稱比對冷卻，並保留原本的施放鎖。 */
  resumePyramidBrain(monster: RuntimeMonster, raw: unknown, now: number, tier3: boolean): void {
    const saved = snapshotRecord(raw);
    if (saved?.['v'] !== 1 || (monster.tier === MonsterTier.Normal && !isShamanCaster(monster))) return;
    const grace = Math.min(3, nonNegativeNumber(saved['hitGrace']));
    if (grace > 0) this.trueDamageReadyAt.set(monster, now + grace * 1000);
    if (!Array.isArray(saved['cooldowns']) && typeof saved['gcd'] !== 'number' && typeof saved['busy'] !== 'number') return;
    const brain = this.createBrain(monster, now, true, false, true, tier3, 'pyramid');
    brain.globalReadyAt = now + Math.min(30, nonNegativeNumber(saved['gcd'])) * 1000;
    brain.lockedUntil = now + Math.min(30, nonNegativeNumber(saved['busy'])) * 1000;
    const cooldowns = (Array.isArray(saved['cooldowns']) ? saved['cooldowns'] : []).map(snapshotRecord);
    brain.attacks.forEach((attack, index) => {
      const entry = cooldowns.find((slot) => slot?.['skill'] === attack.nameKey);
      if (entry) brain.readyAt[index] = now + Math.min(300, nonNegativeNumber(entry['remaining'])) * 1000;
    });
    this.brains.set(monster, brain);
  }

  snapshotBell(monster: RuntimeMonster, indexOf: (monster: RuntimeMonster) => number) {
    const bell = this.brains.get(monster)?.bell;
    return bell && captureMoonBell(bell, indexOf);
  }

  resumeBell(
    monster: RuntimeMonster, raw: RunSnapshotV1['bosses'][number]['moonBell'], now: number,
    bosses: readonly (RuntimeMonster | undefined)[], endless: boolean,
  ): void {
    if (monster.defId !== 'moonlight') return;
    const bell = restoreMoonBell(raw, now, bosses);
    if (!bell) return;
    const existing = this.brains.get(monster);
    if (existing?.tree) {
      bell.lastTick = existing.tree.bellLastTick ?? now;
      existing.bell = bell;
      return;
    }
    const brain = this.createBrain(monster, now, !endless, endless, !endless);
    brain.bell = bell;
    brain.lockedUntil = bell.endsAt + MOON_BELL_RECOVERY_MS;
    this.brains.set(monster, brain);
  }

  throneHoldsSpawns(monster: RuntimeMonster): boolean {
    const throne = this.brains.get(monster)?.throne ?? this.resumedThrones.get(monster);
    return Boolean(throne && throne.mode !== 'perch');
  }

  snapshotThrone(monster: RuntimeMonster): GoblinThrone | undefined {
    const throne = this.brains.get(monster)?.throne ?? this.resumedThrones.get(monster);
    return throne && { ...throne };
  }

  /** 還原王座時鐘。已建立行為樹時直接接回同一隻首領。 */
  resumeThrone(monster: RuntimeMonster, saved: unknown): void {
    if (monster.defId !== 'goblin_king_t') return;
    const throne = restoreGoblinThrone(saved);
    if (!throne) return;
    const brain = this.brains.get(monster);
    if (brain) brain.throne = throne;
    else this.resumedThrones.set(monster, throne);
  }

  snapshotGeffen(monster: RuntimeMonster) {
    return this.geffen.snapshot(monster, this.hasTree(monster));
  }

  /** 世界恢復後，以穩定識別碼將吉芬的召喚物接回原本的遭遇。 */
  resumeGeffen(
    monster: RuntimeMonster, raw: unknown, now: number, spawn: GeffenCombatHost['spawnMinion'],
    find?: GeffenCombatHost['enemyById'],
  ): void {
    this.geffen.resume(monster, raw, now, spawn, find);
  }

  /** 還原護衛期間受損的血量，並依反擊冷卻登記下一擊。 */
  reactToDamage(monster: RuntimeMonster, now: number): void {
    if (monster.tier === MonsterTier.Normal) return;
    const brain = this.brains.get(monster);
    const guard = brain?.reactiveGuard;
    if (guard && now < guard.until && monster.hp > 0 && monster.hp < guard.healTo) {
      monster.hp = guard.healTo;
      if (now >= guard.readyAt && brain.tree) {
        guard.readyAt = now + 1000;
        const warningId = this.nextWarning++;
        const work = { type: 'impact', at: now + 650, handle: guard.handle, warningId, skillKey: guard.skillKey,
          area: koboldCircle({ x: monster.x, y: monster.y }, 200), windupMs: 650, multiplier: 2.6, fx: 'dust', pose: true } as const;
        this.registerTreeWarning(brain, work, warningId, work.at);
        enqueueBossAtom(brain.tree.queue, work);
      }
      return;
    }
    const riposte = brain?.riposte;
    if (!riposte || now >= riposte.until || monster.hp <= 0 || monster.hp >= riposte.healTo) return;
    monster.hp = riposte.healTo;
    if (now >= riposte.readyAt) {
      riposte.readyAt = now + 1000;
      riposte.counter(now);
    }
  }

  guardReduction(monster: RuntimeMonster, now: number): number {
    const guard = this.brains.get(monster)?.guard;
    const reduction = guard && guard.until > now ? guard.reduction : 0;
    return monster.defId === 'kobold_leader' ? Math.max(this.geffen.guard(monster), reduction) : reduction;
  }

  markGuardHit(monster: RuntimeMonster, now: number): void {
    const brain = this.brains.get(monster);
    if (brain && this.guardReduction(monster, now) > 0) brain.guardHitAt = now;
  }

  /** 提供有專用招式的怪物目前預警與演出。 */
  view(monster: RuntimeMonster, now: number): BossView | undefined {
    if (monster.dead || (monster.tier === MonsterTier.Normal && !isShamanCaster(monster) && !isTideElite(monster))) return undefined;
    const isLeader = monster.defId === 'kobold_leader';
    const bossDuel = isLeader ? this.geffen.duelView(monster, now) : undefined;
    const bossBanner = isLeader ? this.geffen.bannerView(monster) : undefined;
    const permanentGuardMs = isLeader && this.geffen.guard(monster) > 0 ? 1e9 : 0;
    const brain = this.brains.get(monster);
    const throne = brain?.throne ?? this.resumedThrones.get(monster);
    const goblinThrone = throne && goblinThroneView(throne);
    const landing = throne && throneLandingArea(throne, now);
    const landingWarning = landing && { ...landing.area, id: -monster.id, totalMs: 1300, remainingMs: landing.remainingMs, fx: '' };
    if (!brain) return bossDuel || permanentGuardMs || throne ? {
      bossDuel, bossGuardMs: permanentGuardMs, goblinThrone, bossElevation: throne ? throneElevation(throne, now) : undefined,
      bossTelegraphs: landingWarning ? [landingWarning] : [],
    } : undefined;
    const animMs = now - brain.animStart;
    const burrow = brain.burrow;
    const sunk = burrow ? Math.min(1, (now - burrow.start) / burrow.sinkMs) : 0;
    const fade = brain.fade;
    const opacity = fade ? fade.from + (fade.to - fade.from) * Math.min(1, (now - fade.start) / fade.durationMs) : 1;
    const guardMs = Math.max(0, (brain.guard?.until ?? 0) - now, (brain.riposte?.until ?? 0) - now, (brain.reactiveGuard?.until ?? 0) - now,
      permanentGuardMs);
    const bell = brain.bell;
    const bellOpacity = !bell ? 1 : bell.tolled
      ? Math.min(1, (now - bell.endsAt) / 300)
      : Math.max(0, 1 - (now - bell.startsAt) / 300);
    return {
      moonBell: bell && moonBellView(bell, now),
      bossDuel,
      bossBanner,
      bossInkVision: this.inkVision?.source === monster && now < this.inkVision.until,
      bossBlades: brain.blades,
      bossTraces: brain.traces?.size ? [...brain.traces.values()] : undefined,
      goblinThrone,
      bossTelegraphs: [
        ...brain.warnings.map(({ endsAt, ...warning }) => ({ ...warning, remainingMs: Math.max(0, endsAt - now) })),
        ...(landingWarning ? [landingWarning] : []),
      ],
      bossZones: brain.zones.map(({ endsAt, pull, pulledAt, ...zone }) => ({ ...zone, remainingMs: Math.max(0, endsAt - now) })),
      bossBurrowed: Boolean(burrow && burrow.until > now),
      bossOpacity: Math.min(opacity * (1 - sunk), bellOpacity, brain.flight?.opacity ?? 1),
      bossElevation: (throne?.transition ? throneElevation(throne, now) : (brain.flight?.elevation ?? brain.elevation)) - sunk * 34,
      bossGuardMs: guardMs,
      bossGuardHitMs: guardMs > 0 ? Math.max(0, 220 - (now - (brain.guardHitAt ?? -Infinity))) : 0,
      bossAttackAnimMs: animMs < 500 ? animMs : undefined,
    };
  }

  /** 回傳是否暫停通用移動與攻擊。 */
  update(monster: RuntimeMonster, host: BossAttackHost): boolean {
    if (monster.dead) {
      this.cancel(monster);
      return false;
    }
    if (monster.tier === MonsterTier.Normal && !isShamanCaster(monster) && !isTideElite(monster)) return false;
    const now = host.nowMs;
    let brain = this.brains.get(monster);
    if (!brain) {
      brain = this.createBrain(monster, now, host.allowSummons, host.endless,
        host.allowFieldOnlyAttacks !== false, host.geffen?.tier3 ?? false, host.fieldStageId);
      if (!brain.attacks.length && !brain.phases.length) return false;
      if (monster.defId === 'goblin_king_t' && host.startThroneClock) {
        brain.throne = this.resumedThrones.get(monster) ?? createGoblinThrone(monster, now);
        this.resumedThrones.delete(monster);
      }
      this.brains.set(monster, brain);
    }

    if (brain.pendingFormation) this.restoreFormation(brain, host);
    const compiled = brain.tree?.compiled;
    if (compiled && !brain.tree!.running) {
      return this.updateCompiledTree(monster, brain, brain.tree!, compiled, host);
    }
    this.advance(monster, brain, host);
    if (monster.dead) return false;
    if (!brain.tree && monster.defId === 'kobold_leader') this.geffen.advance(monster, host);
    if (!brain.tree && brain.bell && !advanceMoonBell(brain.bell, monster, host)) brain.bell = undefined;
    if (monster.dead) return false;
    if (!brain.tree && brain.throne && host.startThroneClock && this.updateThrone(monster, brain, brain.throne, host)) return true;
    if (monster.dead) return false;
    const target = host.target();
    const phaseIndex = monster.bossPhase ?? 0;
    const phase = brain.phases[phaseIndex];
    if (brain.tree) return this.updateTree(monster, brain, brain.tree, host, target, phaseIndex, phase);
    // 原作 $p 的血量階段先於一般冷卻、施放鎖與控制判定。
    if (target && phase && monster.hp <= monster.maxHp * phase.atHpRatio && !this.isHidden(monster, now)) {
      monster.bossPhase = phaseIndex + 1;
      brain.globalReadyAt = now + 3000;
      return this.startCast(monster, brain, host, phase, target);
    }
    if (now < brain.lockedUntil || (brain.formation && !brain.formation.source.dead && now < brain.formation.until)) return true;
    if (!target || controlled(monster) || monster.telegraph?.isArrow || now < brain.globalReadyAt) return false;
    const distance = Math.hypot(target.x - monster.x, target.y - monster.y);
    const slots = brain.throne ? goblinThroneView(brain.throne).skillSlots : brain.attacks.length;
    const ready = brain.attacks.flatMap((attack, i) => (
      (i < slots || (slots > 0 && attack.tier3)) && now >= brain.readyAt[i]! && distance <= attack.range
        && (!attack.sharedCooldown || now >= (this.groupReadyAt.get(attack.sharedCooldown.id) ?? 0)) ? [i] : []
    ));
    if (!ready.length) return false;
    const index = ready[Math.floor(this.rng() * ready.length)]!;
    const attack = brain.attacks[index]!;
    brain.readyAt[index] = now + attack.cooldownMs / host.cadence;
    if (attack.sharedCooldown) this.groupReadyAt.set(attack.sharedCooldown.id, now + attack.sharedCooldown.durationMs);
    this.startGlobalCooldown(monster, brain, host, phaseIndex);
    return this.startCast(monster, brain, host, attack, target);
  }

  /** 保存共同的亂數、預警及動作識別碼。 */
  captureTreeDirector(elapsedMs: number): BossDirectorSnapshot {
    return {
      version: 1, elapsedMs, rng: this.rng.capture!().state, nextWarning: this.nextWarning,
      nextHandle: this.nextHandle, groupReadyAt: [...this.groupReadyAt],
    };
  }

  /** 在恢復個別首領前接回已保存的亂數序列。 */
  restoreTreeDirector(saved: BossDirectorSnapshot): void {
    this.rng = createMulberry32(saved.rng);
    this.nextWarning = saved.nextWarning;
    this.nextHandle = saved.nextHandle;
    for (const [id, deadline] of saved.groupReadyAt) this.groupReadyAt.set(id, deadline);
  }

  /** 判斷該怪物是否已有需要隨場上實體保存的樹。 */
  hasTree(monster: RuntimeMonster): boolean {
    return this.brains.get(monster)?.tree !== undefined;
  }

  /** 保存已啟用行為樹的首領。所有排程資料可經 JSON 往返。 */
  captureTree(monster: RuntimeMonster): BossTreeSnapshot | undefined {
    const brain = this.brains.get(monster);
    const tree = brain?.tree;
    if (!brain || !tree) return undefined;
    const motion = brain.motion;
    const zones = brain.zones.flatMap(({ x, y, radius, id, pulledAt, totalMs, endsAt, pull, slow, style }) =>
      style === 'fire' || style === 'ink' || style === 'vortex' || style === 'rose_vortex' || style === 'mochi' ||
      style === 'poison' || style === 'web'
        ? [{ kind: 'circle' as const, style, x, y, radius, id, pulledAt, totalMs, endsAt, pull, slow }] : []);
    const venom = this.venom?.source === monster && this.venom.handle !== undefined
      ? { until: this.venom.until, handle: this.venom.handle } : undefined;
    return {
      version: 1, tree: tree.state.capture(), born: monster.bornAtSec * 1000,
      readyAt: [...brain.readyAt], globalReadyAt: brain.globalReadyAt, lockedUntil: brain.lockedUntil,
      animStart: Number.isFinite(brain.animStart) ? brain.animStart : null, phaseAt: tree.phaseAt,
      // 哥布林的連續工作可重用物件。快照持有擷取當下的進度副本。
      queue: tree.queue.map((task) => task.type === 'goblin' ? { ...task, job: { ...task.job } } : task),
      fade: brain.fade, bellLastTick: brain.bell?.lastTick,
      randomByHandle: tree.randomByHandle.size ? [...tree.randomByHandle].map(([id, rng]) => [id, rng.capture!().state]) : undefined,
      zones: zones.length ? zones : undefined,
      venom,
      flight: brain.flight, flightHandle: tree.flightHandle, motionHandle: tree.motionHandle,
      motion: motion && { from: motion.from, to: motion.to, start: motion.start, end: motion.end,
        kind: motion.kind, jumpHeight: motion.jumpHeight },
      burrow: brain.burrow, burrowHandle: tree.burrowHandle, guard: brain.guard, guardHitAt: brain.guardHitAt,
      festivalPeers: tree.festivalPeers?.size ? [...tree.festivalPeers].map(([handle, peer]) => {
        const point = peer.unit ?? peer.point;
        return [handle, { id: peer.id, point: { x: point.x, y: point.y } }];
      }) : undefined,
      geffenTier3: tree.geffenTier3,
      formation: brain.formation ? { sourceId: brain.formation.source.id, until: brain.formation.until } : brain.pendingFormation,
      reactiveGuard: brain.reactiveGuard && { ...brain.reactiveGuard },
      trueDamageReadyAt: this.trueDamageReadyAt.get(monster),
      blades: brain.blades?.map((blade) => ({ ...blade })),
      spears: tree.spearsByHandle?.size ? [...tree.spearsByHandle].map(([handle, blades]) => [handle, [...blades]]) : undefined,
      throneBusyUntil: brain.throneBusyUntil,
      traces: brain.traces?.size ? [...brain.traces.values()].map((trace) => ({ ...trace, areas: [...trace.areas] })) : undefined,
      inkVisionUntil: this.inkVision?.source === monster ? this.inkVision.until : undefined,
      elevation: motion?.kind === 'jump' ? brain.elevation : undefined,
    };
  }

  /** 還原該局規則版本的樹，並用已登記的命中重建預警。 */
  restoreTree(monster: RuntimeMonster, raw: unknown, elapsedMs: number, fieldStageId?: string): void {
    const registered = registeredTree(monster.defId, this.treeRules, false, fieldStageId);
    if (!registered || raw === undefined) return;
    const saved = bossTreeSnapshotSchema.parse(raw);
    const rng = this.rng;
    // 建立固定長度的冷卻陣列時，使用臨時亂數流。還原不可消耗場次亂數。
    this.rng = createMulberry32(0);
    let brain: Brain;
    try {
      brain = this.createBrain(monster, elapsedMs, true, false, true, saved.geffenTier3 ?? false, fieldStageId);
    } finally {
      this.rng = rng;
    }
    if (brain.readyAt.length !== saved.readyAt.length) throw new Error('首領快照的招式數不同。');
    const tree = brain.tree!;
    Object.assign(tree, {
      state: new BossTreeState(registered.tree, saved.tree), queue: saved.queue, phaseAt: saved.phaseAt, bellLastTick: saved.bellLastTick,
      running: saved.tree.states[0] === TreeStatus.Running, motionHandle: saved.motionHandle,
      flightHandle: saved.flightHandle, burrowHandle: saved.burrowHandle,
    });
    monster.bornAtSec = saved.born / 1000;
    Object.assign(brain, {
      readyAt: saved.readyAt, globalReadyAt: saved.globalReadyAt, lockedUntil: saved.lockedUntil,
      animStart: saved.animStart ?? -Infinity, motion: saved.motion, elevation: saved.elevation ?? 0,
      flight: saved.flight, fade: saved.fade, burrow: saved.burrow, guard: saved.guard, guardHitAt: saved.guardHitAt,
      pendingFormation: saved.formation, reactiveGuard: saved.reactiveGuard, blades: saved.blades,
      throneBusyUntil: saved.throneBusyUntil,
    });
    for (const [id, state] of saved.randomByHandle ?? []) tree.randomByHandle.set(id, createMulberry32(state));
    if (saved.festivalPeers) tree.festivalPeers = new Map(saved.festivalPeers);
    if (saved.spears) tree.spearsByHandle = new Map(saved.spears.map(([handle, group]) => [handle, new Map(group)]));
    if (saved.trueDamageReadyAt !== undefined) this.trueDamageReadyAt.set(monster, saved.trueDamageReadyAt);
    for (const zone of saved.zones ?? []) brain.zones.push({ ...zone, slow: zone.slow });
    if (saved.venom) this.venom = { source: monster, ...saved.venom };
    if (saved.traces) brain.traces = new Map(saved.traces.map((trace) => [trace.id, trace]));
    if (saved.inkVisionUntil !== undefined) this.inkVision = { source: monster, until: saved.inkVisionUntil };
    for (const work of saved.queue) {
      if (work.type === 'impact') this.registerTreeWarning(brain, work, work.warningId, work.at);
    }
    brain.warnings.sort((a, b) => a.id - b.id);
    this.brains.set(monster, brain);
  }

  /** 直接執行相容樹。先推進腳本，再檢查血量階段及一般招式。 */
  private updateCompiledTree(
    monster: RuntimeMonster, brain: Brain, tree: TreeBinding, selector: CompiledSelector, host: BossAttackHost,
  ): boolean {
    const now = host.nowMs;
    if ((tree.queue[0]?.at ?? Infinity) <= now) this.advanceTreeAtoms(monster, brain, tree, host);
    if (monster.dead) return false;
    if (brain.motion) advanceMotion(monster, brain, host.bounds, now);
    if (brain.zones.length) this.advanceZonePull(brain, host, now);
    const scriptHolds = selector.script && this.runTreeScript(selector.script, monster, brain, host);
    if (monster.dead) return false;
    if (scriptHolds) return true;
    const phaseIndex = monster.bossPhase ?? 0;
    const phase = tree.phases[phaseIndex];
    if (phase && monster.hp <= monster.maxHp * phase.atHpRatio && !this.isHidden(monster, now)) {
      const target = host.target();
      if (target) return this.startTreePhase(monster, brain, tree, phaseIndex, phase, host, target);
    }
    if (now < brain.lockedUntil || (brain.formation && !brain.formation.source.dead && now < brain.formation.until)) return true;
    if (now < brain.globalReadyAt || monster.telegraph?.isArrow || controlled(monster)) return false;
    const target = host.target();
    if (!target) return false;
    const dx = target.x - monster.x;
    const dy = target.y - monster.y;
    if (Math.abs(dx) > selector.maxRange || Math.abs(dy) > selector.maxRange) return false;
    const distance = Math.hypot(dx, dy);
    const slots = brain.throne ? goblinThroneView(brain.throne).skillSlots : brain.attacks.length;
    let count = 0;
    for (let slot = 0; slot < selector.order.length; slot++) {
      const { attack, index } = selector.order[slot]!;
      if ((index < slots || (slots > 0 && attack.tier3)) && now >= brain.readyAt[index]! && distance <= attack.range &&
          (!attack.sharedCooldown || now >= (this.groupReadyAt.get(attack.sharedCooldown.id) ?? 0))) {
        this.readyTreeAttacks[count++] = slot;
      }
    }
    if (!count) return false;
    const leaf = selector.order[this.readyTreeAttacks[Math.floor(this.rng() * count)]!]!;
    return this.castTreeProgram(monster, brain, tree, leaf.program, leaf.attack, leaf.index, target, host);
  }

  /** 呼叫由 Script 葉登記的專屬腳本。保留個別腳本原有狀態。 */
  private runTreeScript(
    script: NonNullable<CompiledSelector['script']>, monster: RuntimeMonster, brain: Brain, host: BossAttackHost,
  ): boolean {
    if (script === 'moonBell' && brain.bell && !advanceMoonBell(brain.bell, monster, host)) brain.bell = undefined;
    if (script === 'goblinThrone' && brain.throne && host.startThroneClock) {
      return holdThronePerch(brain.throne, monster, host.nowMs) || this.updateThrone(monster, brain, brain.throne, host);
    }
    if (script === 'geffen') this.geffen.advance(monster, host);
    return false;
  }

  /** 先更新階段及冷卻，再啟動階段技能或封印鐘。 */
  private startTreePhase(
    monster: RuntimeMonster, brain: Brain, tree: TreeBinding, phaseIndex: number,
    phase: BossTreePhase, host: BossAttackHost, target: Point,
  ): boolean {
    const now = host.nowMs;
    const previous = brain.phases[phaseIndex]!;
    const effect = phase.effect;
    monster.bossPhase = phaseIndex + 1;
    tree.phaseAt = now;
    brain.globalReadyAt = now + 3000;
    this.announceCast(monster, host, previous.nameKey);
    if (effect.kind === 'moonBell') {
      const rng = createMulberry32(Math.floor(this.rng() * 0x80000000));
      brain.bell = startMoonBell(host.target() ?? target, rng, effect.durationMs, effect.sealed, host);
      emitBossImpact(host, { x: monster.x, y: monster.y }, 45, { fx: 'fx_smoke' });
      brain.lockedUntil = now + (effect.durationMs + MOON_BELL_RECOVERY_MS);
      this.advance(monster, brain, host);
      return true;
    }
    brain.lockedUntil = now + effect.lockMs;
    this.executeTreeAtom(monster, brain, tree, host, target, this.nextHandle++, effect, previous.nameKey);
    return effect.lockMs > 0;
  }

  /** 接受技能並保存招式及共用冷卻。原子完成時間獨立於施放鎖。 */
  private castTreeProgram(
    monster: RuntimeMonster, brain: Brain, tree: TreeBinding, program: BossProgram, attack: BossAttack,
    index: number, target: Point, host: BossAttackHost,
  ): boolean {
    this.cooldownTreeCast(monster, brain, host, attack, index, program);
    this.executeTreeAtom(monster, brain, tree, host, target, this.nextHandle++, program, attack.nameKey);
    if (brain.throne) brain.throneBusyUntil = attack.throneBusyMs === undefined ? brain.lockedUntil : host.nowMs + attack.throneBusyMs;
    return brain.lockedUntil > host.nowMs;
  }

  /** 登記已接受招式的時間與呈現事件。 */
  private cooldownTreeCast(
    monster: RuntimeMonster, brain: Brain, host: BossAttackHost, attack: BossAttack, index: number, program: BossProgram,
  ): void {
    const now = host.nowMs;
    brain.readyAt[index] = now + attack.cooldownMs / host.cadence;
    if (attack.sharedCooldown) this.groupReadyAt.set(attack.sharedCooldown.id, now + attack.sharedCooldown.durationMs);
    this.startGlobalCooldown(monster, brain, host, monster.bossPhase ?? 0);
    this.announceCast(monster, host, attack.nameKey);
    brain.lockedUntil = now + program.lockMs;
  }

  /** 推進已選用樹的首領。通常只有招式就緒時才需要走訪節點。 */
  private updateTree(
    monster: RuntimeMonster, brain: Brain, tree: TreeBinding, host: BossAttackHost, target: Point | undefined,
    phaseIndex: number, phase: BossPhaseAttack | undefined,
  ): boolean {
    const now = host.nowMs;
    const hold = now < brain.lockedUntil ||
      Boolean(brain.formation && !brain.formation.source.dead && now < brain.formation.until);
    const canSelect = !hold && !!target && now >= brain.globalReadyAt && !monster.telegraph?.isArrow && !controlled(monster);
    if (!canSelect && !phase && !tree.running && !brain.bell) return hold;
    const distance = target ? Math.hypot(target.x - monster.x, target.y - monster.y) : Infinity;
    const current = this.treeFrame ??= { monster, brain, tree, host, target, distance, phase, phaseIndex, canSelect, hold };
    current.monster = monster;
    current.brain = brain;
    current.tree = tree;
    current.host = host;
    current.target = target;
    current.distance = distance;
    current.phase = phase;
    current.phaseIndex = phaseIndex;
    current.canSelect = canSelect;
    current.hold = hold;
    tree.running = tree.state.tick(this.treeHost) === TreeStatus.Running;
    return current.hold;
  }

  /** 共用既有共用冷卻公式，避免兩種控制器長期漂移。 */
  private startGlobalCooldown(monster: RuntimeMonster, brain: Brain, host: BossAttackHost, phaseIndex: number): void {
    let phaseHaste = 1;
    const phases = brain.tree?.phases ?? brain.phases;
    for (let i = 0; i < phaseIndex && i < phases.length; i++) phaseHaste = phases[i]!.haste ?? phaseHaste;
    const base = isShamanCaster(monster) ? 4000 : monster.tier === MonsterTier.Mvp ? 2200 : 3000;
    brain.globalReadyAt = host.nowMs + base * host.gcdMultiplier * monster.bossBrainHaste * phaseHaste / host.cadence;
  }

  /** 讀取本步的首領、玩家及時間條件。 */
  private treeCondition(node: BossTreeCondition, current: TreeFrame): boolean {
    const { monster, host, tree, phaseIndex, distance, target } = current;
    if (node.kind === 'CanSelectAttack') return current.canSelect;
    if (node.kind === 'PlayerStationary') return !!target && (host.playerStillMs ?? 0) >= node.heldMs;
    if (node.kind === 'PlayerDistance' && !target) return false;
    let value: number;
    switch (node.kind) {
      case 'HpRatio': value = monster.hp / monster.maxHp; break;
      case 'Phase': value = phaseIndex; break;
      case 'PlayerDistance': value = distance; break;
      case 'MinionCount': value = host.countMinions?.(node.scope === 'owner' ? monster : undefined) ?? 0; break;
      case 'Time': value = host.nowMs - (node.from === 'spawn' ? monster.bornAtSec * 1000
        : node.from === 'floor' ? host.floorStartedMs ?? 0 : node.from === 'phase' ? tree.phaseAt : 0); break;
    }
    return node.op === 'lte' ? value <= node.value : node.op === 'gte' ? value >= node.value : value === node.value;
  }

  /** 純查詢，先驗證階段、射程、或技能是否能開始。 */
  private canStartTreeAction(node: BossTreeAction, current: TreeFrame): boolean {
    const { monster, brain, tree, host, target, phase, distance } = current;
    if (node.kind === 'AdvancePhase') {
      const next = tree.phases[current.phaseIndex] ?? phase;
      return !!target && !!next && monster.hp <= monster.maxHp * next.atHpRatio && !this.isHidden(monster, host.nowMs);
    }
    if (node.kind === 'Cast') {
      const i = tree.attackIndexes.get(node.attack) ?? -1;
      const attack = brain.attacks[i];
      const slots = brain.throne ? goblinThroneView(brain.throne).skillSlots : brain.attacks.length;
      return current.canSelect && !!attack && (i < slots || (slots > 0 && attack.tier3 === true)) && host.nowMs >= brain.readyAt[i]! && distance <= attack.range
        && (!attack.sharedCooldown || host.nowMs >= (this.groupReadyAt.get(attack.sharedCooldown.id) ?? 0));
    }
    if (node.kind === 'Move') return !!target && !brain.motion;
    if (node.kind === 'Hide') return !brain.flight;
    if (node.kind === 'Script') return (node.script === 'moonBell' && !!brain.bell)
      || (node.script === 'goblinThrone' && !!brain.throne && !!host.startThroneClock)
      || (node.script === 'geffen' && monster.defId === 'kobold_leader');
    if (node.kind === 'Summon' || (node.kind === 'Atom' && node.atom.type === 'Summon')) return !!target && host.allowSummons;
    return !!target;
  }

  /** 啟動樹葉並登記其擁有的動作。施放鎖獨立於等待結果。 */
  private startTreeAction(node: BossTreeAction, current: TreeFrame): number {
    const { monster, brain, tree, host, target, phase } = current;
    const now = host.nowMs;
    if (node.kind === 'AdvancePhase') {
      const next = tree.phases[current.phaseIndex];
      if (next) current.hold = this.startTreePhase(monster, brain, tree, current.phaseIndex, next, host, target!);
      else {
        monster.bossPhase = current.phaseIndex + 1;
        tree.phaseAt = now;
        brain.globalReadyAt = now + 3000;
        current.hold = this.startCast(monster, brain, host, phase!, target!);
      }
      return 0;
    }
    if (node.kind === 'Script') {
      const holds = this.runTreeScript(node.script, monster, brain, host);
      if (monster.dead || holds) {
        current.hold = !monster.dead && holds;
        return 0;
      }
      current.target = host.target();
      current.distance = current.target ? Math.hypot(current.target.x - monster.x, current.target.y - monster.y) : Infinity;
      current.canSelect &&= !!current.target;
      // 沒有鎖住首領的專屬腳本，推進後繼續選招。
      return -1;
    }
    const handle = this.nextHandle++;
    if (node.kind === 'Move' || node.kind === 'Hide') {
      if (node.kind === 'Move') {
        const angle = Math.atan2(target!.y - monster.y, target!.x - monster.x);
        const to = clampToMap(host.bounds, { x: monster.x + Math.cos(angle) * node.distance,
          y: monster.y + Math.sin(angle) * node.distance });
        if (node.durationMs === 0) {
          const next = sweepDash(host.bounds, monster, to);
          monster.x = next.x;
          monster.y = next.y;
        }
        else {
          brain.motion = { from: { x: monster.x, y: monster.y }, to, start: now, end: now + node.durationMs, kind: 'dash' };
          tree.motionHandle = handle;
        }
      } else {
        brain.flight = { until: now + node.durationMs, elevation: 0, opacity: 0 };
        tree.flightHandle = handle;
      }
      if (node.durationMs > 0) enqueueBossAtom(tree.queue, { type: 'finish', at: now + node.durationMs, handle });
      return handle;
    }
    const program = node.kind === 'Cast' ? tree.programs.get(node.attack) : undefined;
    let skillKey: string | undefined;
    if (program) {
      const index = tree.attackIndexes.get(program.id)!;
      const attack = brain.attacks[index]!;
      skillKey = attack.nameKey;
      this.cooldownTreeCast(monster, brain, host, attack, index, program);
      current.canSelect = false;
    }
    this.executeTreeAtom(monster, brain, tree, host, target!, handle, program, skillKey, node);
    if (program) {
      const attack = brain.attacks[tree.attackIndexes.get(program.id)!]!;
      if (brain.throne) brain.throneBusyUntil = attack.throneBusyMs === undefined ? brain.lockedUntil : now + attack.throneBusyMs;
      current.hold = brain.lockedUntil > now;
    }
    return handle;
  }

  /** 經共用技能樹登記原子並推進立即到期的工作。 */
  private executeTreeAtom(
    monster: RuntimeMonster, brain: Brain, tree: TreeBinding, host: BossAttackHost, target: Point, handle: number,
    program?: { readonly root: BossProgramNode }, skillKey?: string, node?: BossTreeAction,
  ): void {
    const now = host.nowMs;
    const rng = createMulberry32(Math.floor(this.rng() * 0x80000000));
    const aim = host.target() ?? target!;
    const context = {
      handle, now, source: monster, target: aim, lockedTarget: target, rng, baseRadius: monster.def.radius,
      guard: (durationMs: number, reduction: number) => { brain.guard = { until: now + durationMs, reduction }; },
      goblinJump: (to: Point, windupMs: number, radius: number, multiplier: number) =>
        this.queueGoblinJump(monster, brain, tree, host, handle, skillKey, now, to, windupMs, radius, multiplier),
      formKobolds: (heading: number) => this.queueKoboldFormation(monster, brain, tree, host, handle, skillKey, heading),
      poseKobolds: () => this.poseKobolds(host, aim, now),
      koboldCounter: (durationMs: number) => {
        brain.reactiveGuard = { until: now + durationMs, healTo: monster.hp, readyAt: now, handle, skillKey };
      },
      koboldLeader: (kind: 'rally' | 'duel' | 'banner') => {
        const safe = (point: Point) => walkableLanding(host.bounds, monster, point);
        if (kind === 'rally') this.geffen.startRally(monster, host, rng, safe);
        else if (kind === 'duel') this.geffen.startDuel(monster, aim, host, safe);
        else brain.lockedUntil = now + this.geffen.startBanner(monster, aim, host, safe);
        brain.animStart = now;
      },
      warnNow: (warning: Omit<Extract<BossAtomTask, { type: 'warn' }>, 'type' | 'at' | 'handle' | 'skillKey'>) =>
        this.warnTreeAtom(brain, tree, host, { ...warning, at: now, handle, skillKey, type: 'warn' }),
      move: (to: Point, delayMs: number, durationMs: number, kind: 'jump' | 'dash') => {
        const start = now + delayMs;
        brain.motion = { from: { x: monster.x, y: monster.y }, to, start, end: start + durationMs, kind };
        tree.motionHandle = handle;
      },
      persist: (area: Extract<BattleBossArea, { kind: 'circle' }>, durationMs: number, spec: PersistentArea) =>
        this.enqueueTreeZone(brain, tree, { at: now, handle, skillKey }, area, durationMs, spec),
      woodBurst: (point: Point, radius: number, audible: boolean) => festivalWoodBurst({
        areaEffect: (area, style) => host.emit({ type: 'boss_area_fx', area, style, terrainOverlay: true }),
        effect: (target, size, impact) => emitBossImpact(host, target, size, impact),
      }, point, radius, audible),
      holdPeer: () => {
        const unit = findGroupPeer(monster, host);
        if (unit) {
          const peers = tree.festivalPeers ??= new Map();
          peers.set(handle, { id: unit.id, point: { x: unit.x, y: unit.y }, unit });
        }
      },
      projectile: (
        from: Point, to: Point, radius: number, durationMs: number, height: number, style: 'mochi' | 'peach', spin: number,
      ) => this.emitFestivalProjectile(host, monster, from, to, radius, durationMs, height, style, spin),
      pose: (at: number) => { brain.animStart = at; },
      face: (point: Point) => facePoint(monster, point),
      summon: (random: () => number = rng, requested: MonsterSummonSpec | string | undefined = tree.summon) => {
        brain.animStart = now;
        const spec = typeof requested === 'string' ? MONSTER_SUMMON_SPECS.find((entry) =>
          entry.bossId === monster.defId && entry.minionId === requested) : requested;
        if (spec) summonBossMinions(monster, host, spec, random);
      },
      announce: (key: string) => host.emit({ type: 'announce', key }),
      effect: (point: Point, radius: number, impact: Impact) => emitBossImpact(host, point, radius, impact),
      nextTrace: () => this.nextWarning++,
      trace: (id: number, style: BattleBossTrace['style'], areas: readonly BattleBossTraceArea[]) =>
        this.setTreeTrace(brain, id, style, areas),
      walkable: (point: Point) => host.bounds.isWalkable?.(point.x, point.y) ?? true,
      safe: (point: Point) => walkableLanding(host.bounds, monster, point),
      woundStages: () => Math.max(0, Math.min(3, Math.floor((1 - monster.hp / monster.maxHp) * 4))),
      spawnEgg: (point: Point) => {
        const egg = host.geffen?.spawnMinion('argiope_egg', walkableLanding(host.bounds, monster, point));
        if (egg) egg.maxHp = egg.hp = Math.max(1, Math.round(monster.maxHp * 0.012));
        return egg;
      },
      groundDistance: (origin: Point, angle: number, length: number) => groundChargeDistance(host.bounds, origin, angle, length),
      lockFor: (durationMs: number) => { brain.lockedUntil = now + durationMs; },
      spawnTidePillar: (point: Point) => host.geffen?.spawnMinion('tide_pillar', walkableLanding(host.bounds, monster, point))?.id,
      rememberRandom: () => tree.randomByHandle.set(handle, rng),
      enqueue: (task: BossAtomTask) => enqueueBossAtom(tree.queue, skillKey === undefined ? task : { ...task, skillKey }),
    };
    if (program) startBossProgram(program.root, context);
    else if (node?.kind === 'Atom') startBossProgram(node.atom, context);
    else if (node?.kind === 'Summon') context.summon();
    this.advance(monster, brain, host);
  }

  /** 不配置搜尋回呼，檢查是否仍有此葉節點的工作。 */
  private treeActionPending(tree: TreeBinding, handle: number): boolean {
    for (const task of tree.queue) if (task.handle === handle) return true;
    return false;
  }

  /** 撤銷指定葉節點尚未結算的工作及它持有的移動或隱身。 */
  private cancelTreeAction({ tree, brain }: TreeFrame, handle: number): void {
    for (let i = tree.queue.length - 1; i >= 0; i--) {
      const task = tree.queue[i]!;
      if (task.handle !== handle) continue;
      if (task.type === 'impact') this.removeTreeWarning(brain, task.warningId);
      if (task.type === 'zoneEnd') this.removeTreeZone(brain, task.zoneId);
      tree.queue.splice(i, 1);
    }
    tree.randomByHandle.delete(handle);
    if (this.venom?.handle === handle) this.venom = undefined;
    tree.festivalPeers?.delete(handle);
    tree.spearsByHandle?.delete(handle);
    if (tree.motionHandle === handle) {
      tree.motionHandle = undefined;
      brain.motion = undefined;
    }
    if (tree.flightHandle === handle) {
      tree.flightHandle = undefined;
      brain.flight = undefined;
    }
    if (tree.burrowHandle === handle) {
      tree.burrowHandle = undefined;
      brain.burrow = undefined;
    }
  }

  /** 用同一筆可保存的資料建立預警並延遲結算。 */
  private registerTreeWarning(
    brain: Brain, work: Extract<BossAtomTask, { type: 'warn' | 'impact' }>, id: number, endsAt: number,
  ): void {
    const impact = bossAtomImpact(work.fx);
    brain.warnings.push({ ...work.area, id, endsAt, totalMs: impact.progressMs ?? work.windupMs,
      fx: impact.fx ?? '', tint: impact.tint });
  }

  /** 移除單一工作擁有的預警。沒有相符 ID 時保持現狀。 */
  private removeTreeWarning(brain: Brain, id: number): boolean {
    for (let i = 0; i < brain.warnings.length; i++) {
      if (brain.warnings[i]!.id !== id) continue;
      brain.warnings.splice(i, 1);
      return true;
    }
    return false;
  }

  /** 讓排程依到期時間執行。首領死亡即停止剩餘動作。 */
  private advanceTreeAtoms(monster: RuntimeMonster, brain: Brain, tree: TreeBinding, host: BossAttackHost): void {
    while (!monster.dead && tree.queue[0] && tree.queue[0].at <= host.nowMs) {
      const task = tree.queue.shift()!;
      if (brain.motion) advanceMotion(monster, brain, host.bounds, task.at);
      if (brain.zones.length) this.advanceZonePull(brain, host, task.at);
      const at = task.at;
      switch (task.type) {
        case 'goblin':
          advanceGoblinJob(task.job, this.getGoblinRuntime(monster, brain, tree, host, task));
          break;
        case 'kobold':
          advanceKoboldJob(task.job, this.getKoboldRuntime(monster, brain, tree, host, task));
          break;
        case 'workshop':
          this.advanceWorkshopJob(monster, brain, tree, host, task);
          break;
        case 'field':
          this.advanceFieldJob(monster, brain, tree, host, task);
          break;
        case 'festival':
          advanceFestivalJob(task.job, this.getFestivalRuntime(monster, brain, tree, host, task));
          break;
        case 'ink':
          advanceInkJob(task.job, this.getInkRuntime(monster, brain, tree, host, task));
          break;
        case 'pose':
          brain.animStart = at;
          break;
        case 'vortex': {
          const area = { kind: 'circle' as const, ...task.center, radius: task.radius };
          const pull = { speed: task.speed, innerRadius: 20 };
          this.enqueueTreeZone(brain, tree, task, area, 3200, { style: task.style, pull });
          break;
        }
        case 'hop':
          facePoint(monster, task.to);
          brain.motion = { from: { x: monster.x, y: monster.y }, to: task.to, start: at,
            end: at + task.durationMs, kind: 'jump', jumpHeight: task.height };
          tree.motionHandle = task.handle;
          break;
        case 'burrow':
          brain.burrow = { until: at + task.durationMs, start: at, sinkMs: task.sinkMs };
          tree.burrowHandle = task.handle;
          emitBossImpact(host, { x: monster.x, y: monster.y }, 70, bossAtomImpact('burrowStart'));
          break;
        case 'excavate': {
          const target = host.target() ?? task.fallback;
          const area = { kind: 'circle' as const, ...target, radius: task.radius };
          if (task.gold) {
            enqueueBossAtom(tree.queue, { type: 'goldDrop', at: at + Math.max(0, task.windupMs - 520),
              handle: task.handle, area });
          }
          this.warnTreeAtom(brain, tree, host, {
            type: 'warn', at, handle: task.handle, skillKey: task.skillKey, area, windupMs: task.windupMs,
            multiplier: task.multiplier, fx: task.gold ? 'goldExcavate' : 'quiet', pose: true, surfaceMs: task.surfaceMs,
          });
          break;
        }
        case 'goldDrop':
          host.emit({ type: 'boss_area_fx', area: task.area, style: 'gold_drop', terrainOverlay: true });
          break;
        case 'finish':
          if (tree.motionHandle === task.handle) tree.motionHandle = undefined;
          if (tree.flightHandle === task.handle) {
            tree.flightHandle = undefined;
            brain.flight = undefined;
          }
          break;
        case 'impact':
          this.impactTreeAtom(monster, brain, tree, host, task);
          break;
        case 'aim':
        case 'emberAim': {
          const point = host.target() ?? task.fallback;
          const area = { kind: 'circle' as const, x: point.x + task.dx, y: point.y + task.dy, radius: task.radius };
          if (task.type === 'emberAim') {
            enqueueBossAtom(tree.queue, { type: 'ember', at: at + (task.windupMs - 520), handle: task.handle,
              target: { x: area.x, y: area.y }, offset: task.offset, height: task.height, radius: task.emberRadius });
          }
          this.warnTreeAtom(brain, tree, host, {
            type: 'warn', at, handle: task.handle, area, windupMs: task.windupMs, multiplier: task.multiplier,
            fx: task.type === 'aim' ? task.fx ?? 'thunder' : task.first ? 'emberFirst' : 'emberNext', pose: false,
            fireMs: task.type === 'emberAim' ? task.fireMs : undefined,
            ...(task.type === 'aim' && task.trueDamage !== undefined && { trueDamage: task.trueDamage }),
            skillKey: task.skillKey,
          });
          break;
        }
        case 'bubbleWindup': {
          const target = host.target() ?? task.fallback;
          const origin = { x: monster.x, y: monster.y };
          facePoint(monster, target);
          this.warnTreeAtom(brain, tree, host, {
            type: 'warn', at, handle: task.handle, skillKey: task.skillKey,
            area: { kind: 'cone', ...origin, radius: task.radius,
              halfAngle: task.halfAngle, angle: Math.atan2(target.y - origin.y, target.x - origin.x) },
            windupMs: task.windupMs, multiplier: task.multiplier, fx: 'bubbleSpray', pose: true, spray: task.spray,
          });
          break;
        }
        case 'bubble':
          host.emit({ type: 'boss_bubble', ...task.from, targetX: task.to.x, targetY: task.to.y,
            radius: task.radius, durationMs: task.durationMs });
          break;
        case 'jumpWindup': {
          const target = host.target() ?? task.fallback;
          const landing = walkableLanding(host.bounds, monster, target);
          const flightMs = Math.min(420, task.windupMs * 0.45);
          const start = at + (task.windupMs - flightMs);
          facePoint(monster, landing);
          brain.motion = { from: { x: monster.x, y: monster.y }, to: landing, start, end: start + flightMs, kind: 'jump' };
          tree.motionHandle = task.handle;
          this.warnTreeAtom(brain, tree, host, {
            type: 'warn', at, handle: task.handle, area: { kind: 'circle', ...landing, radius: task.radius },
            windupMs: task.windupMs, multiplier: task.multiplier, fx: task.fx, pose: true, skillKey: task.skillKey,
          });
          break;
        }
        case 'dustCharge':
        case 'chargeWindup': {
          const target = host.target() ?? task.fallback;
          const origin = { x: monster.x, y: monster.y };
          const angle = Math.atan2(target.y - origin.y, target.x - origin.x);
          const distance = groundChargeDistance(host.bounds, origin, angle, task.length);
          facePoint(monster, target);
          this.warnTreeAtom(brain, tree, host, {
            type: 'warn', at, handle: task.handle, area: { kind: 'line', ...origin, angle, radius: distance, width: task.width },
            windupMs: task.windupMs, multiplier: task.multiplier, pose: true, skillKey: task.skillKey,
            ...(task.type === 'dustCharge' ? { fx: task.streak ? 'streakCharge' as const : 'dustCharge' as const } : {
              fx: 'groundCharge' as const, chargeTrail: { trail: task.trail, last: task.last },
              dash: {
                to: { x: origin.x + Math.cos(angle) * distance, y: origin.y + Math.sin(angle) * distance },
                durationMs: groundChargeMs,
              },
            }),
          });
          break;
        }
        case 'dashDust':
          emitBossImpact(host, { x: monster.x, y: monster.y }, task.radius,
            bossAtomImpact(task.first ? 'dust' : 'silentDust', task.radius));
          break;
        case 'dashWater': {
          const area = { kind: 'circle' as const, x: monster.x, y: monster.y, radius: task.radius };
          host.emit({ type: 'boss_area_fx', area, style: 'wave', terrainOverlay: true });
          if (task.first) emitBossImpact(host, area, task.radius, bossAtomImpact('waterRing'));
          break;
        }
        case 'dashColored': {
          const point = { x: monster.x, y: monster.y };
          if (task.style === 'gold') this.emitTreeGoldBurst(host, point, task.radius, task.first);
          else {
            host.emit({ type: 'boss_area_fx', area: fieldCircle(point, task.radius), style: 'dark', terrainOverlay: true });
            if (task.first) emitBossImpact(host, point, task.radius, bossAtomImpact('darkSmoke'));
          }
          break;
        }
        case 'dashFire': {
          const point = { x: monster.x, y: monster.y };
          emitBossImpact(host, point, task.radius, task.first
            ? { fx: task.fx, sound: 'ef_firehit', volume: 0.35, limit: 4 } : { fx: task.fx });
          this.enqueueTreeZone(brain, tree, task,
            { kind: 'circle', ...point, radius: task.fireRadius }, task.durationMs,
            { style: 'fire', damage: { intervalMs: 500, multiplier: task.multiplier, delayMs: 150 } });
          break;
        }
        case 'pillarWatch': {
          const pillar = findEncounterUnit(host.geffen, task.pillarId);
          if (!pillar || pillar.dead) {
            this.removeTreeWarning(brain, task.warningId);
            const index = tree.queue.findIndex((work) => work.type === 'impact' && work.warningId === task.warningId);
            if (index >= 0) tree.queue.splice(index, 1);
          } else if (at < task.endsAt) {
            enqueueBossAtom(tree.queue, { ...task, at: Math.min(at + 20, task.endsAt) });
          }
          break;
        }
        case 'pillarEnd': {
          const pillar = findEncounterUnit(host.geffen, task.pillarId);
          if (pillar) host.geffen?.despawnMinion(pillar);
          break;
        }
        case 'warn':
          this.warnTreeAtom(brain, tree, host, task);
          break;
        case 'shadowIntro':
          emitBossImpact(host, { x: monster.x, y: monster.y }, 45, { fx: 'fx_smoke' });
          brain.flight = { until: at + 2200, elevation: 0, opacity: 1 };
          brain.fade = { start: at, from: 1, to: 0, durationMs: 300 };
          break;
        case 'shadowSurface': {
          const point = clampToMap(host.bounds, task.to);
          monster.x = point.x;
          monster.y = point.y;
          facePoint(monster, task.aim);
          brain.animStart = at;
          brain.fade = { start: at, from: 0, to: 1, durationMs: 150 };
          break;
        }
        case 'shadowFade':
          brain.fade = { start: at, from: 1, to: 0, durationMs: 280 };
          break;
        case 'blinkStart':
          this.shadowSmoke(host, monster, 45);
          brain.fade = { start: at, from: 1, to: 0, durationMs: 320 };
          enqueueBossAtom(tree.queue, { ...task, type: 'blinkLand', at: at + 320 });
          break;
        case 'blinkLand': {
          const rng = tree.randomByHandle.get(task.handle)!;
          const point = blinkPoint(host.bounds, host.target() ?? task.fallback, rng, 55, 85, 12);
          if (task.last) tree.randomByHandle.delete(task.handle);
          monster.x = point.x;
          monster.y = point.y;
          facePoint(monster, host.target() ?? task.fallback);
          brain.fade = { start: at, from: 0, to: 1, durationMs: 150 };
          this.shadowSmoke(host, point, 45);
          this.warnTreeAtom(brain, tree, host, {
            type: 'warn', at, handle: task.handle, area: { kind: 'circle', ...point, radius: task.radius },
            windupMs: task.windupMs, multiplier: task.multiplier, fx: task.fx ?? 'moonHit', pose: true, skillKey: task.skillKey,
          });
          break;
        }
        case 'ember':
          host.emit({
            type: 'boss_ember', monsterId: monster.id, x: task.target.x + task.offset.x,
            y: task.target.y + task.offset.y, targetX: task.target.x, targetY: task.target.y,
            height: task.height, radius: task.radius, durationMs: 520, ...(task.style && { style: task.style }),
          });
          break;
        case 'blazeWindup':
        case 'coneWindup': {
          const target = host.target() ?? task.fallback;
          const dx = target.x - monster.x;
          const dy = target.y - monster.y;
          facePoint(monster, target);
          this.warnTreeAtom(brain, tree, host, {
            type: 'warn', at, handle: task.handle, area: { kind: 'cone', x: monster.x, y: monster.y,
              angle: Math.atan2(dy, dx), halfAngle: task.halfAngle, radius: task.radius },
            windupMs: task.windupMs, multiplier: task.multiplier,
            fx: task.type === 'coneWindup' ? task.fx : 'blazeCone', pose: true, skillKey: task.skillKey,
          });
          break;
        }
        case 'zoneHit':
          this.hitTreeArea(monster, host, task.area, task.multiplier, task.skillKey);
          break;
        case 'zoneEnd':
          this.removeTreeZone(brain, task.zoneId);
          break;
      }
    }
  }

  /** 建立預警，並以相同資料登記對應的命中。 */
  private warnTreeAtom(
    brain: Brain, tree: TreeBinding, host: BossAttackHost, task: Extract<BossAtomTask, { type: 'warn' }>,
  ): number {
    if ((task.fx === 'tentacle' || task.fx === 'tentacleLead') &&
        host.bounds.isWalkable?.(task.area.x, task.area.y) === false) return 0;
    if (task.fx === 'shadowCone') this.shadowSmoke(host, task.area, 42);
    const id = this.nextWarning++;
    const endsAt = task.at + task.windupMs;
    this.registerTreeWarning(brain, task, id, endsAt);
    enqueueBossAtom(tree.queue, { ...task, type: 'impact', at: endsAt, warningId: id });
    if (task.fieldCue?.kind === 'dive') {
      brain.flight = { until: endsAt, elevation: 0, opacity: 1 };
      tree.flightHandle = task.handle;
      enqueueBossAtom(tree.queue, { type: 'field', at: task.at + 20, handle: task.handle,
        job: { kind: 'diveTick', warningId: id, elapsed: 20, fallback: task.fieldCue.fallback } });
    }
    if (task.fieldCue?.kind === 'sac') {
      enqueueBossAtom(tree.queue, { type: 'field', at: task.at + 20, handle: task.handle,
        job: { kind: 'sacWatch', warningId: id, eggId: task.fieldCue.eggId, endsAt } });
    }
    if (task.pillarId !== undefined) {
      const job = { handle: task.handle, pillarId: task.pillarId };
      enqueueBossAtom(tree.queue, { ...job, type: 'pillarWatch', at: Math.min(task.at + 20, endsAt), warningId: id, endsAt });
      enqueueBossAtom(tree.queue, { ...job, type: 'pillarEnd', at: endsAt + 20 });
    }
    return id;
  }

  /** 結算預警。原招式附加的效果和火區先於實際傷害。 */
  private impactTreeAtom(
    monster: RuntimeMonster, brain: Brain, tree: TreeBinding, host: BossAttackHost,
    task: Extract<BossAtomTask, { type: 'impact' }>,
  ): void {
    if (!this.removeTreeWarning(brain, task.warningId)) return;
    const { area, at, multiplier } = task;
    if (task.pose) brain.animStart = at;
    if (task.surfaceMs !== undefined) {
      const point = clampToMap(host.bounds, area);
      monster.x = point.x;
      monster.y = point.y;
      brain.burrow = task.surfaceMs > 0 && brain.burrow ? { ...brain.burrow, start: at, sinkMs: task.surfaceMs } : undefined;
      if (!brain.burrow) tree.burrowHandle = undefined;
      const dustRadius = area.radius * 0.8;
      if (task.fx === 'goldExcavate') {
        this.emitTreeGoldBurst(host, area, area.radius);
        emitBossImpact(host, area, dustRadius, bossAtomImpact('silentDust'));
      } else {
        emitBossImpact(host, area, dustRadius, bossAtomImpact('dust', dustRadius));
      }
    }
    if ((task.fx === 'dustCharge' || task.fx === 'streakCharge') && area.kind === 'line') {
      this.impactTreeDustCharge(monster, brain, tree, host, area, task);
      return;
    }
    if (task.dash) {
      const { to, durationMs } = task.dash;
      const end = at + durationMs;
      brain.motion = { from: { x: area.x, y: area.y }, to, start: at, end, kind: 'dash' };
      tree.motionHandle = task.handle;
      enqueueBossAtom(tree.queue, { type: 'finish', at: end, handle: task.handle });
    }
    if (task.chargeTrail && area.kind === 'line') {
      if (task.chargeTrail.trail.material === 'gold') {
        host.emit({ type: 'boss_area_fx', area, style: 'gold_dash', terrainOverlay: true });
      }
      this.enqueueChargeTrail(tree, task, area, task.chargeTrail);
      this.hitGroundCharge(monster, host, area, multiplier, task.skillKey);
      return;
    }
    if (task.fx === 'jadeLine' && task.center) {
      const center = { kind: 'circle', ...task.center, radius: 85 } as const;
      host.emit({ type: 'boss_area_fx', area: center, style: 'rose', terrainOverlay: true });
      if (task.pose) emitBossImpact(host, task.center, 85, bossAtomImpact('rose'));
    }
    if (task.fx === 'lotusLead') emitBossImpact(host, area, area.radius, { sound: 'water_spray', volume: 0.35, limit: 3 });
    if (task.fx === 'krakenCross' && area.kind === 'line') {
      const radius = area.width * 0.6;
      const impact = bossAtomImpact('tentacle', radius);
      for (let index = 0; index <= 4; index++) {
        const distance = area.radius * index / 4;
        emitBossImpact(host, { x: area.x + Math.cos(area.angle) * distance, y: area.y + Math.sin(area.angle) * distance }, radius, impact);
      }
    }
    if (task.fx === 'krakenOuter' && area.kind === 'ring') {
      const distance = (area.radius + area.innerRadius) / 2;
      const radius = (area.radius - area.innerRadius) * 0.6;
      const impact = bossAtomImpact('tentacle', radius);
      for (let index = 0; index < 10; index++) {
        const angle = index * Math.PI * 2 / 10;
        emitBossImpact(host, { x: area.x + Math.cos(angle) * distance, y: area.y + Math.sin(angle) * distance }, radius, impact);
      }
      this.warnTreeAtom(brain, tree, host, { type: 'warn', at, handle: task.handle, skillKey: task.skillKey,
        area: { kind: 'circle', x: area.x, y: area.y, radius: 95 }, windupMs: 900, multiplier: 2.5,
        fx: 'krakenInner', pose: false });
    }
    const koboldCue = task.koboldCue;
    const koboldHits = koboldCue
      ? executeKoboldCue(koboldCue, area, this.getKoboldRuntime(monster, brain, tree, host, task)) : true;
    if (task.fieldCue && this.impactFieldCue(monster, brain, tree, host, task)) return;
    if (task.fx === 'pyramidRings') {
      emitBossImpact(host, { x: area.x, y: area.y }, area.radius, pyramidBossImpact(area.radius));
    }
    if (task.workshopCue) this.impactWorkshopCue(brain, tree, host, task);
    const goblinCue = task.goblinCue;
    if (goblinCue) goblinBeforeHit(goblinCue, area, this.getGoblinRuntime(monster, brain, tree, host, task));
    if (task.cue) executeFestivalCue(task.cue, area, this.getFestivalRuntime(monster, brain, tree, host, task));
    if (task.pyramidCue) this.impactPyramidCue(brain, host, area, task.pyramidCue);
    if (task.spray && area.kind === 'cone') this.enqueueTreeBubbles(tree, task, area, task.spray);
    if (task.fx === 'sword') {
      const ring = { kind: 'ring', x: area.x, y: area.y, radius: 270, innerRadius: 258 } as const;
      host.emit({ type: 'boss_area_fx', area: ring, style: 'slash', terrainOverlay: true });
    }
    const impact = bossAtomImpact(task.fx, area.radius);
    if (impact.areaFx) host.emit({ type: 'boss_area_fx', area, style: impact.areaFx, terrainOverlay: true });
    emitBossImpact(host, area, area.radius, impact);
    if (task.fireMs !== undefined) this.enqueueTreeFire(brain, tree, task, task.fireMs);
    if ((task.fx === 'poisonFog' || task.fx === 'poisonFogLead') && area.kind === 'circle') {
      this.enqueueTreeZone(brain, tree, task, area, 6000, { style: 'poison', damage: { intervalMs: 500, multiplier: 0.3 } });
    }
    if ((task.fx === 'inkCloud' || task.fx === 'inkCloudLead') && area.kind === 'circle') {
      this.enqueueTreeZone(brain, tree, task, area, 6000, { style: 'ink', damage: { intervalMs: 500, multiplier: 0.3 } });
    }
    if (task.skipDamage || (task.pillarId !== undefined &&
        findEncounterUnit(host.geffen, task.pillarId)?.dead !== false)) return;
    if (task.shelters) {
      const target = host.target();
      if (target && task.shelters.some(({ x, y }) => Math.hypot(target.x - x, target.y - y) < 75)) return;
    }
    if (!koboldHits) return;
    if (task.trueDamage !== undefined || koboldCue?.kind === 'formation') {
      this.hitScriptedArea(monster, host, task);
      return;
    }
    const hit = this.hitTreeArea(monster, host, area, multiplier, task.skillKey);
    if (hit && task.fieldCue?.kind === 'bite') this.startFieldPoison(monster, tree, task);
    if (hit && task.fieldCue?.kind === 'gust') {
      enqueueBossAtom(tree.queue, { type: 'field', at: at + 20, handle: task.handle,
        job: { kind: 'push', angle: fieldAngle(area, host.target() ?? task.fieldCue.fallback), elapsed: 20 } });
    }
    if (hit && task.workshopCue) this.hitWorkshopCue(tree, host, task);
    if (goblinCue && hit) goblinAfterHit(goblinCue, this.getGoblinRuntime(monster, brain, tree, host, task));
    if (task.fx === 'inkEyes') inkEyesHit(this.getInkRuntime(monster, brain, tree, host, task), hit);
    if (hit && task.oncePerHandle) {
      for (let index = 0; index < tree.queue.length; index++) {
        const pending = tree.queue[index]!;
        if (pending.type === 'impact' && pending.handle === task.handle) {
          // 已擷取的快照可能仍持有工作。只更新目前場次的排程。
          tree.queue[index] = { ...pending, skipDamage: true };
        }
      }
    }
  }

  /** 推進可續玩的追蹤落點、衝鋒、擊退及場地效果。 */
  private advanceWorkshopJob(
    monster: RuntimeMonster, brain: Brain, tree: TreeBinding, host: BossAttackHost,
    task: Extract<BossAtomTask, { type: 'workshop' }>,
  ): void {
    const { at, handle, job, skillKey } = task;
    switch (job.kind) {
      case 'coldBolt':
      case 'stormGust': {
        const aim = host.target() ?? job.fallback;
        const point = { x: aim.x + job.dx, y: aim.y + job.dy };
        const coldBolt = job.kind === 'coldBolt';
        this.warnTreeAtom(brain, tree, host, { type: 'warn', at, handle, skillKey, pose: false,
          area: circle(point, coldBolt ? 68 : 82), windupMs: coldBolt ? 950 : 1100, multiplier: coldBolt ? 1.6 : 1.7,
          fx: coldBolt ? 'coldBolt' : 'frostGust',
          workshopCue: coldBolt ? { kind: 'slow', factor: 0.35, durationMs: 1800 } : { kind: 'freeze', chance: 1 / 3 } });
        break;
      }
      case 'frostNova':
        this.warnTreeAtom(brain, tree, host, { type: 'warn', at, handle, skillKey,
          area: { kind: 'ring', ...job.origin, innerRadius: job.innerRadius, radius: job.radius },
          windupMs: 1050, multiplier: 2.3, fx: 'frostNova', pose: true, workshopCue: { kind: 'freeze', chance: 0.5 } });
        break;
      case 'windPush': {
        const player = host.target();
        const total = 140 * (1 - (1 - job.elapsed / 200) ** 2);
        const previous = 140 * (1 - (1 - (job.elapsed - 20) / 200) ** 2);
        if (player) host.pullPlayer?.(sweepDash(host.bounds, player, offset(player, job.angle, total - previous)));
        if (job.elapsed < 200) enqueueBossAtom(tree.queue, { ...task, at: at + 20, job: { ...job, elapsed: job.elapsed + 20 } });
        break;
      }
      case 'galeBurst': {
        const point = { x: monster.x, y: monster.y };
        host.emit({ type: 'boss_area_fx', area: circle(point, 55), style: 'wave', terrainOverlay: true });
        emitBossImpact(host, point, 55, job.first
          ? { fx: 'str_freeze', sound: 'ef_icearrow', volume: 0.4, limit: 3 } : { fx: 'str_freeze' });
        break;
      }
      case 'driftDash':
        facePoint(monster, job.to);
        brain.animStart = at;
        brain.motion = { from: { x: monster.x, y: monster.y }, to: job.to, start: at, end: at + 110, kind: 'dash' };
        tree.motionHandle = handle;
        break;
      case 'driftWarning':
        this.warnTreeAtom(brain, tree, host, { type: 'warn', at, handle, skillKey, pose: false,
          area: goblinSegment(job.from, job.to, 80), windupMs: job.windupMs, multiplier: 2, fx: 'quiet',
          workshopCue: { kind: 'driftFire', point: job.to, fx: job.fx, first: job.first } });
        break;
      case 'steamBoard':
        for (let row = 0; row < 3; row++) for (let column = 0; column < 3; column++) {
          if ((row + column + job.wave) % 2) continue;
          const point = { x: job.center.x + (column - 1) * 130, y: job.center.y + (row - 1) * 130 };
          this.warnTreeAtom(brain, tree, host, { type: 'warn', at, handle, skillKey,
            area: line({ x: point.x - 61, y: point.y }, 0, 122, 122),
            windupMs: 1000, multiplier: 2.1, fx: 'quiet', pose: false,
            workshopCue: { kind: 'boardWave', point, audible: row + column === 0 } });
        }
        break;
    }
  }

  /** 先建立命中特效及後續場地影響，再交由共用命中判定處理傷害。 */
  private impactWorkshopCue(
    brain: Brain, tree: TreeBinding, host: BossAttackHost, task: Extract<BossAtomTask, { type: 'impact' }>,
  ): void {
    const { area, at, handle, skillKey, workshopCue: cue } = task;
    switch (cue?.kind) {
      case 'frostVortex':
        this.enqueueTreeZone(brain, tree, task, circle({ x: area.x, y: area.y }, 220), 3200,
          { style: 'vortex', slow: 0.35, damage: { intervalMs: 600, multiplier: 0.45, delayMs: 300 } });
        break;
      case 'galeDash':
        brain.motion = { from: { x: area.x, y: area.y }, to: cue.to, start: at, end: at + 280, kind: 'dash' };
        tree.motionHandle = handle;
        host.emit({ type: 'boss_area_fx', area, style: 'charge', terrainOverlay: true });
        for (let index = 0; index < 3; index++) {
          enqueueBossAtom(tree.queue, { type: 'workshop', at: at + ((index + 0.5) / 3) * 280, handle, skillKey,
            job: { kind: 'galeBurst', first: index === 0 } });
        }
        break;
      case 'driftFire':
        emitBossImpact(host, cue.point, 48, cue.first
          ? { fx: cue.fx, sound: 'ef_firehit', volume: 0.35, limit: 4 } : { fx: cue.fx });
        this.enqueueTreeZone(brain, tree, task, circle(cue.point, 60), 3500,
          { style: 'fire', damage: { intervalMs: 500, multiplier: 0.3, delayMs: 150 } });
        break;
      case 'boardWave':
        host.emit({ type: 'boss_area_fx', area: circle(cue.point, 58.5), style: 'wave', terrainOverlay: true });
        if (cue.audible) emitBossImpact(host, cue.point, 58.5, { sound: 'water_spray', volume: 0.4, limit: 2 });
        break;
    }
  }

  /** 冰凍、減速與擊退只在傷害命中後生效。 */
  private hitWorkshopCue(tree: TreeBinding, host: BossAttackHost, task: Extract<BossAtomTask, { type: 'impact' }>): void {
    const { handle, at, workshopCue: cue } = task;
    switch (cue?.kind) {
      case 'freeze':
        host.inflictPlayerStatus?.('freeze', cue.chance);
        break;
      case 'slow':
        host.geffen?.slowPlayer(cue.factor, cue.durationMs);
        break;
      case 'frostVortex':
        host.geffen?.slowPlayer(0.5, 2400);
        break;
      case 'galeDash':
        host.geffen?.slowPlayer(0.4, 2000);
        break;
      case 'windPush':
        enqueueBossAtom(tree.queue, { type: 'workshop', at: at + 20, handle,
          job: { kind: 'windPush', angle: cue.angle, elapsed: 20 } });
        break;
    }
  }

  /** 依各施放者的三秒保護結算真實傷害。 */
  private hitBossTrueDamage(monster: RuntimeMonster, host: BossAttackHost, at: number, fraction: number, skillKey?: string): void {
    if (!host.geffen || at < (this.trueDamageReadyAt.get(monster) ?? 0)) return;
    this.trueDamageReadyAt.set(monster, at + 3000);
    host.hurt(host.geffen.maxPlayerHp * fraction, true, undefined, skillKey);
  }

  /** 以本步座標與時間推進吉芬招式和薩滿的落點。 */
  private advanceFieldJob(
    monster: RuntimeMonster, brain: Brain, tree: TreeBinding, host: BossAttackHost,
    task: Extract<BossAtomTask, { type: 'field' }>,
  ): void {
    const { at, handle, job, skillKey } = task;
    switch (job.kind) {
      case 'bite':
        this.warnTreeAtom(brain, tree, host, { type: 'warn', at, handle, skillKey,
          area: { kind: 'cone', x: monster.x, y: monster.y, angle: job.angle, halfAngle: 0.55, radius: 260 },
          multiplier: 2.2, windupMs: 750, fx: 'quiet', pose: true, fieldCue: { kind: 'bite', first: job.first } });
        break;
      case 'diveTick':
        this.trackFieldDive(monster, brain, tree, host, task, job);
        break;
      case 'push': {
        const { angle, elapsed } = job;
        const player = host.target();
        const total = 300 * (1 - (1 - elapsed / 320) ** 2);
        const previous = 300 * (1 - (1 - (elapsed - 20) / 320) ** 2);
        if (player) host.pullPlayer?.(sweepDash(host.bounds, player, fieldOffset(player, angle, total - previous)));
        if (elapsed < 320) enqueueBossAtom(tree.queue, { ...task, at: at + 20, job: { ...job, elapsed: elapsed + 20 } });
        break;
      }
      case 'poisonTick': {
        const player = host.target();
        if (this.venom?.source !== monster || this.venom.handle !== handle || at >= this.venom.until || !player) break;
        host.hurt(monster.damage * 0.15, undefined, undefined, skillKey);
        host.emit({ type: 'boss_area_fx', area: fieldCircle(player, 22), style: 'venom', terrainOverlay: true });
        enqueueBossAtom(tree.queue, { ...task, at: at + 500 });
        break;
      }
      case 'sacWatch': {
        let next = job;
        if (!job.canceled) {
          const egg = findEncounterUnit(host.geffen, job.eggId);
          if (!egg || egg.dead) {
            this.removeTreeWarning(brain, job.warningId);
            const index = tree.queue.findIndex((work) => work.type === 'impact' && work.warningId === job.warningId);
            if (index >= 0) tree.queue.splice(index, 1);
            this.finishFieldEggs(tree, handle);
            next = { ...job, canceled: true };
          }
        }
        // 原排程仍會推進同一時刻的蛛網減速。蛋囊死亡時只取消孵化。
        if (at < job.endsAt) enqueueBossAtom(tree.queue, { ...task, at: Math.min(at + 20, job.endsAt), job: next });
        break;
      }
      case 'shamanDraw': {
        const rng = tree.randomByHandle.get(handle)!;
        const side = rng() < 0.5 ? -1 : 1;
        const offset = { x: side * (90 + rng() * 60), y: -30 - rng() * 40 };
        const height = 280 + rng() * 80;
        enqueueBossAtom(tree.queue, { type: 'ember', at: at + 880, handle, target: job.point, offset, height,
          radius: 80, style: 'shaman' });
        this.warnTreeAtom(brain, tree, host, { type: 'warn', at, handle, skillKey, area: fieldCircle(job.point, 115),
          multiplier: 0, trueDamage: 0.25, windupMs: 1400, fx: job.index === 0 ? 'shamanLead' : 'shamanArea', pose: false });
        if (job.index === 8) tree.randomByHandle.delete(handle);
        break;
      }
    }
  }

  /** 俯衝先追蹤預警位置，再用同一落點下降和命中。 */
  private trackFieldDive(
    monster: RuntimeMonster, brain: Brain, tree: TreeBinding, host: BossAttackHost,
    task: Extract<BossAtomTask, { type: 'field' }>,
    job: Extract<typeof task.job, { kind: 'diveTick' }>,
  ): void {
    const { warningId, elapsed } = job;
    const workIndex = tree.queue.findIndex((work) => work.type === 'impact' && work.warningId === warningId);
    const work = tree.queue[workIndex];
    if (!work || work.type !== 'impact' || work.area.kind !== 'circle') return;
    let point: Point = work.area;
    if (elapsed < 1900) {
      const aim = host.target() ?? job.fallback;
      const fraction = 20 / 240;
      point = { x: point.x + (aim.x - point.x) * fraction, y: point.y + (aim.y - point.y) * fraction };
      this.moveTreeWarning(brain, tree, warningId, point);
    }
    const climb = Math.min(1, elapsed / 350);
    const descent = Math.max(0, Math.min(1, (elapsed - 2340) / 260));
    if (elapsed === 2360) Object.assign(monster, clampToMap(host.bounds, walkableLanding(host.bounds, monster, point)));
    brain.flight = { until: work.at, elevation: 280 * climb * (1 - descent), opacity: 1 - 0.9 * climb * (1 - descent) };
    if (elapsed < 2580) enqueueBossAtom(tree.queue, { ...task, at: task.at + 20, job: { ...job, elapsed: elapsed + 20 } });
  }

  /** 保留命中前的場地效果。蛋囊自行結算命中及孵化。 */
  private impactFieldCue(
    monster: RuntimeMonster, brain: Brain, tree: TreeBinding, host: BossAttackHost,
    task: Extract<BossAtomTask, { type: 'impact' }>,
  ): boolean {
    const cue = task.fieldCue!;
    const { area, handle } = task;
    switch (cue.kind) {
      case 'bite': {
        if (area.kind !== 'cone') break;
        const point = fieldOffset(area, area.angle, 156);
        host.emit({ type: 'boss_area_fx', area: fieldCircle(point, 104), style: 'venom', terrainOverlay: true });
        if (cue.first) emitBossImpact(host, point, 104, fieldVenomSound);
        break;
      }
      case 'spit':
        if (area.kind !== 'circle') break;
        host.emit({ type: 'boss_area_fx', area, style: 'venom', terrainOverlay: true });
        this.enqueueTreeZone(brain, tree, task, area, 5000, { style: 'poison', damage: { intervalMs: 500, multiplier: 0.25 } });
        break;
      case 'web':
        if (area.kind === 'circle') this.enqueueTreeZone(brain, tree, task, area, 4000, { style: 'web', slow: 0.35 });
        break;
      case 'sac': {
        const egg = findEncounterUnit(host.geffen, cue.eggId);
        if (egg && !egg.dead) {
          host.emit({ type: 'boss_area_fx', area, style: 'venom', terrainOverlay: true });
          emitBossImpact(host, area, area.radius, fieldVenomSound);
          this.hitTreeArea(monster, host, area, 1.8, task.skillKey);
          const facing = tree.randomByHandle.get(handle)!() * Math.PI * 2;
          for (const angle of [facing, facing + Math.PI]) {
            host.geffen?.spawnMinion('argiope_spawn', walkableLanding(host.bounds, monster, fieldOffset(egg, angle, 50)));
          }
          host.geffen?.despawnMinion(egg);
        }
        this.finishFieldEggs(tree, handle);
        return true;
      }
      case 'dive': {
        tree.flightHandle = undefined;
        brain.flight = undefined;
        const point = { x: area.x, y: area.y };
        emitBossImpact(host, point, 110, bossAtomImpact('dust', 110));
        emitBossImpact(host, point, 110, { shake: { durationMs: 300, magnitude: 5 } });
        break;
      }
      case 'grid':
        emitBossImpact(host, cue.lane, 80, { sound: 'ef_bash', volume: 0.4, limit: 3,
          shake: { durationMs: 150, magnitude: 3 } });
        break;
      case 'gust':
        break;
    }
    return false;
  }

  /** 即使有不同首領接續命中，場上同時只保留一份中毒進度。 */
  private startFieldPoison(
    monster: RuntimeMonster, tree: TreeBinding, task: Extract<BossAtomTask, { type: 'impact' }>,
  ): void {
    const { at, handle, skillKey } = task;
    if (this.venom && this.venom.until > at) {
      this.venom.until = Math.max(this.venom.until, at + 3000);
      return;
    }
    this.venom = { source: monster, handle, until: at + 3000 };
    enqueueBossAtom(tree.queue, { type: 'field', at: at + 500, handle, skillKey, job: { kind: 'poisonTick' } });
  }

  /** 只有孵化仍可能發生時，才保存蛋囊共用的亂數進度。 */
  private finishFieldEggs(tree: TreeBinding, handle: number): void {
    if (!tree.queue.some((work) => work.type === 'impact' && work.handle === handle && work.fieldCue?.kind === 'sac')) {
      tree.randomByHandle.delete(handle);
    }
  }


  /** 使用同一圓形效果處理金殼、鑽地和衝鋒。只有前導爆發播放音效。 */
  private emitTreeGoldBurst(host: BossAttackHost, point: Point, radius: number, audible = true): void {
    const area = fieldCircle({ x: point.x, y: point.y }, radius);
    host.emit({ type: 'boss_area_fx', area, style: 'gold', terrainOverlay: true });
    if (audible) emitBossImpact(host, point, radius, {
      sound: 'ef_coin', volume: 0.4, limit: 4, shake: { durationMs: 200, magnitude: Math.min(6, 2 + radius / 50) },
    });
  }

  /** 依照警示保留的點位，在傷害之前結算金幣或金字塔素材。 */
  private impactPyramidCue(
    brain: Brain, host: BossAttackHost, area: BattleBossArea, cue: PyramidCue,
  ): void {
    switch (cue.kind) {
      case 'shell':
        brain.guard = undefined;
        this.emitTreeGoldBurst(host, area, area.radius);
        emitBossImpact(host, area, area.radius, { shake: { durationMs: 350, magnitude: 7 } });
        break;
      case 'goldTile':
        emitBossImpact(host, cue.point, 95 / 2, {
          sound: 'ef_coin', volume: 0.5, limit: 3, shake: { durationMs: 150, magnitude: 3 },
        });
        break;
      case 'mandibles':
        this.emitTreeGoldBurst(host, cue.point, cue.radius);
        break;
      case 'native':
        for (const point of cue.points) {
          emitBossImpact(host, point, cue.radius, pyramidBossImpact(cue.radius));
        }
        break;
    }
  }

  /** 鎖定一輪泡泡的飛行參數。兩輪使用同一施放亂數。 */
  private enqueueTreeBubbles(
    tree: TreeBinding, task: Extract<BossAtomTask, { type: 'impact' }>,
    area: Extract<BattleBossArea, { kind: 'cone' }>, spray: NonNullable<typeof task.spray>,
  ): void {
    const { handle, at } = task;
    const rng = tree.randomByHandle.get(handle)!;
    for (let index = 0; index < spray.bubbles; index++) {
      const direction = area.angle + (rng() * 2 - 1) * area.halfAngle * 0.85;
      const distance = area.radius * (0.45 + rng() * 0.55);
      const radius = 9 + rng() * 16;
      const durationMs = 240 + rng() * 300;
      const from = { x: area.x + Math.cos(direction) * 24, y: area.y + Math.sin(direction) * 24 };
      const to = { x: area.x + Math.cos(direction) * distance, y: area.y + Math.sin(direction) * distance };
      enqueueBossAtom(tree.queue, { type: 'bubble', at: at + index / spray.bubbles * spray.durationMs,
        handle, from, to, radius, durationMs });
    }
    if (spray.last) tree.randomByHandle.delete(handle);
  }

  /** 依預警終點推進衝鋒。沿線塵土使用各時刻實際可抵達的位置。 */
  private impactTreeDustCharge(
    monster: RuntimeMonster, brain: Brain, tree: TreeBinding, host: BossAttackHost,
    area: Extract<BattleBossArea, { kind: 'line' }>, task: Extract<BossAtomTask, { type: 'impact' }>,
  ): void {
    const { at, handle, multiplier } = task;
    const { x, y, angle, radius: distance, width } = area;
    const travelMs = 280;
    if (task.fx === 'streakCharge') host.emit({ type: 'boss_area_fx', area, style: 'charge', terrainOverlay: true });
    brain.motion = {
      from: { x, y }, to: { x: x + Math.cos(angle) * distance, y: y + Math.sin(angle) * distance },
      start: at, end: at + travelMs, kind: 'dash',
    };
    tree.motionHandle = handle;
    const count = Math.max(2, Math.round(distance / (width * 1.6)));
    for (let i = 0; i < count; i++) {
      enqueueBossAtom(tree.queue, { type: 'dashDust', at: at + (i + 0.5) / count * travelMs,
        handle, radius: width / 2, first: i === 0 });
    }
    this.hitGroundCharge(monster, host, area, multiplier, task.skillKey);
  }

  /** 依原警示形狀與地形遮擋結算衝鋒傷害。 */
  private hitGroundCharge(
    monster: RuntimeMonster, host: BossAttackHost, area: Extract<BattleBossArea, { kind: 'line' }>,
    multiplier: number, skillKey?: string,
  ): void {
    const target = host.target();
    const { isWalkable, walkCells } = host.bounds;
    if (target && multiplier > 0 && isInsideBossArea(area, target.x, target.y) &&
        hasWalkableLine(isWalkable, area.x, area.y, target.x, target.y, walkCells)) {
      host.hurt(monster.damage * multiplier, undefined, undefined, skillKey);
    }
  }

  /** 沿衝鋒排定水花或火花。沿線工作執行時才讀取實際位置。 */
  private enqueueChargeTrail(
    tree: TreeBinding, task: Extract<BossAtomTask, { type: 'impact' }>,
    area: Extract<BattleBossArea, { kind: 'line' }>, charge: NonNullable<typeof task.chargeTrail>,
  ): void {
    const { handle, skillKey } = task;
    const { trail, last } = charge;
    const count = Math.max(2, Math.round(area.radius / (area.width * 1.6)));
    const rng = tree.randomByHandle.get(handle);
    for (let index = 0; index < count; index++) {
      const step = { at: task.at + (index + 0.5) / count * groundChargeMs, handle, skillKey,
        radius: area.width / 2, first: index === 0 };
      switch (trail.material) {
        case 'water':
          enqueueBossAtom(tree.queue, { ...step, type: 'dashWater' });
          break;
        case 'dark':
        case 'gold':
          enqueueBossAtom(tree.queue, { ...step, type: 'dashColored', style: trail.material });
          break;
        case 'fire':
          enqueueBossAtom(tree.queue, { ...step, type: 'dashFire', fx: fireTrailSprites[Math.floor(rng!() * 3)]!,
            fireRadius: area.width * 0.55, durationMs: trail.durationMs, multiplier: trail.multiplier });
          break;
      }
    }
    if (last) tree.randomByHandle.delete(handle);
  }

  /** 跳躍使用安全落點，命中後依原招式的位置顯示煙霧。 */
  private queueGoblinJump(
    monster: RuntimeMonster, brain: Brain, tree: TreeBinding, host: BossAttackHost, handle: number,
    skillKey: string | undefined, at: number, target: Point, windupMs: number, radius: number, multiplier: number,
  ): void {
    const landing = walkableLanding(host.bounds, monster, target);
    const flightMs = Math.min(420, windupMs * 0.45);
    const start = at + (windupMs - flightMs);
    facePoint(monster, landing);
    brain.motion = { from: { x: monster.x, y: monster.y }, to: landing, start, end: start + flightMs, kind: 'jump' };
    tree.motionHandle = handle;
    this.warnTreeAtom(brain, tree, host, { type: 'warn', at, handle, skillKey, windupMs, multiplier,
      area: { kind: 'circle', ...landing, radius }, pose: true, fx: 'quiet',
      goblinCue: { kind: 'trident', point: target, radius } });
  }

  /** 以相同來源和排程推進哥布林工作，不為每個動畫工作重建場地介面。 */
  private getGoblinRuntime(
    monster: RuntimeMonster, brain: Brain, tree: TreeBinding, host: BossAttackHost, task: BossAtomTask,
  ): GoblinRuntime {
    const frame = this.goblinFrame ??= this.createGoblinFrame(monster, brain, tree, host, task);
    frame.monster = monster;
    frame.brain = brain;
    frame.tree = tree;
    frame.host = host;
    frame.task = task;
    return frame.runtime;
  }

  /** 將哥布林的長時間工作接到當前戰鬥介面。排程保留原施放的傷害來源。 */
  private createGoblinFrame(
    monster: RuntimeMonster, brain: Brain, tree: TreeBinding, host: BossAttackHost, task: BossAtomTask,
  ): GoblinFrame {
    const runtime: GoblinRuntime = {
      get at() { return frame.task.at; },
      get source() { return frame.monster; },
      target: () => frame.host.target(),
      face: (point) => facePoint(frame.monster, point),
      pose: () => { frame.brain.animStart = frame.task.at; },
      dash: (from, to, durationMs) => {
        const start = frame.task.at;
        frame.brain.motion = { from, to, start, end: start + durationMs, kind: 'dash' };
        frame.tree.motionHandle = frame.task.handle;
      },
      jump: (to, windupMs, radius, multiplier) => this.queueGoblinJump(frame.monster, frame.brain, frame.tree,
        frame.host, frame.task.handle, frame.task.skillKey, frame.task.at, to, windupMs, radius, multiplier),
      pull: (point) => {
        const target = frame.host.target();
        if (target) frame.host.pullPlayer?.(sweepDash(frame.host.bounds, target, point));
      },
      slow: (factor, duration) => frame.host.geffen?.slowPlayer(factor, duration),
      warn: (warning) => { this.warnTreeAtom(frame.brain, frame.tree, frame.host,
        { ...warning, type: 'warn', at: frame.task.at, handle: frame.task.handle, skillKey: frame.task.skillKey }); },
      enqueue: (at, job: GoblinJob) => enqueueBossAtom(frame.tree.queue,
        { type: 'goblin', at, handle: frame.task.handle, skillKey: frame.task.skillKey, job }),
      reschedule: (at) => {
        frame.task.at = at;
        enqueueBossAtom(frame.tree.queue, frame.task);
      },
      hit: (area, damage) => { this.hitTreeArea(frame.monster, frame.host, area, damage, frame.task.skillKey); },
      nextTrace: () => this.nextWarning++,
      trace: (id, style, areas) => this.setTreeTrace(frame.brain, id, style, areas),
      blades: (blades) => { frame.brain.blades = blades.length ? blades : undefined; },
      updateSpear: (index, blade) => {
        const all = frame.tree.spearsByHandle ??= new Map();
        const handle = frame.task.handle;
        let spears = all.get(handle);
        if (!spears) all.set(handle, spears = new Map());
        if (blade) spears.set(index, blade);
        else spears.delete(index);
        frame.brain.blades = spears.size ? [...spears.values()] : undefined;
        if (spears.size === 0) all.delete(handle);
      },
      refreshSpears: () => {
        const spears = frame.tree.spearsByHandle?.get(frame.task.handle);
        frame.brain.blades = spears?.size ? [...spears.values()] : undefined;
      },
      areaEffect: (area, style) => frame.host.emit({ type: 'boss_area_fx', area, style, terrainOverlay: true }),
      effect: (point, size, impact) => emitBossImpact(frame.host, point, size, impact),
    };
    const frame = { monster, brain, tree, host, task, runtime };
    return frame;
  }

  /** 還原隊形的來源。若來源已死亡，移除該隊形留下的位移。 */
  private restoreFormation(brain: Brain, host: BossAttackHost): void {
    const saved = brain.pendingFormation!;
    brain.pendingFormation = undefined;
    const source = findEncounterUnit(host.geffen, saved.sourceId);
    if (!source || source.dead) {
      brain.motion = undefined;
      return;
    }
    brain.formation = { source, until: saved.until };
    if (brain.motion) brain.motion = { ...brain.motion, source };
  }

  /** 聯合攻擊沿用小隊的姿勢，只改變既有藍圖中可用的朝向與動畫。 */
  private poseKobolds(host: BossAttackHost, aim: Point, at: number): void {
    for (const ally of host.geffen?.enemies ?? []) {
      if (ally.dead || (ally.defId !== 'kobold_axe' && ally.defId !== 'kobold_hammer' && ally.defId !== 'kobold_mace')) continue;
      const brain = this.brains.get(ally);
      if (brain) brain.animStart = at;
      if (ally.x !== aim.x) ally.facingX = aim.x > ally.x ? 1 : -1;
    }
  }

  /** 依小隊順序安排站位及衝鋒，讓每條路線保留造成傷害的實體。 */
  private queueKoboldFormation(
    monster: RuntimeMonster, brain: Brain, tree: TreeBinding, host: BossAttackHost, handle: number,
    skillKey: string | undefined, angle: number,
  ): void {
    const at = host.nowMs;
    const origin = { x: monster.x, y: monster.y };
    const allies = host.geffen?.enemies.filter((unit) =>
      unit !== monster && !unit.dead && unit.tier !== MonsterTier.Normal && unit.def.group === monster.def.group) ?? [];
    for (const [index, member] of [monster, ...allies].entries()) {
      let memberBrain = this.brains.get(member);
      if (!memberBrain) {
        memberBrain = this.createBrain(member, at, host.allowSummons, host.endless, host.allowFieldOnlyAttacks !== false,
          host.geffen?.tier3 ?? false, host.fieldStageId);
        this.brains.set(member, memberBrain);
      }
      const lateral = (index % 2 ? 1 : -1) * Math.ceil(index / 2) * (90 + 75);
      const from = walkableLanding(host.bounds, monster, {
        x: origin.x - Math.sin(angle) * lateral, y: origin.y + Math.cos(angle) * lateral,
      });
      const to = { x: from.x + Math.cos(angle) * 600, y: from.y + Math.sin(angle) * 600 };
      member.facingX = Math.cos(angle) >= 0 ? 1 : -1;
      memberBrain.formation = { source: monster, until: at + 950 + 620 };
      memberBrain.motion = { from: { x: member.x, y: member.y }, to: from, start: at, end: at + 450, kind: 'dash', source: monster };
      this.warnTreeAtom(brain, tree, host, { type: 'warn', at, handle, skillKey, area: koboldLine(from, angle, 600, 90),
        windupMs: 950, multiplier: 0, fx: 'quiet', pose: false,
        koboldCue: { kind: 'formation', memberId: member.id, to, damage: 2, first: index === 0 } });
    }
  }

  /** 真實傷害依各首領的三秒限制結算。隊形傷害歸屬於各自的衝鋒者。 */
  private hitScriptedArea(
    monster: RuntimeMonster, host: BossAttackHost, task: Extract<BossAtomTask, { type: 'impact' }>,
  ): void {
    const player = host.target();
    if (monster.dead || !player || !isInsideBossArea(task.area, player.x, player.y)) return;
    const cue = task.koboldCue;
    if (cue?.kind === 'formation') {
      const source = cue.memberId === monster.id ? monster : findEncounterUnit(host.geffen, cue.memberId);
      if (source && !source.dead) host.hurt(source.damage * cue.damage, false, source, task.skillKey);
    } else if (task.trueDamage !== undefined) {
      this.hitBossTrueDamage(monster, host, task.at, task.trueDamage, task.skillKey);
    }
  }

  /** 重用犬妖工作介面，保留固定的隊形、碰撞與警示順序。 */
  private getKoboldRuntime(
    monster: RuntimeMonster, brain: Brain, tree: TreeBinding, host: BossAttackHost, task: BossAtomTask,
  ): KoboldRuntime {
    const frame = this.koboldFrame ??= this.createKoboldFrame(monster, brain, tree, host, task);
    frame.monster = monster;
    frame.brain = brain;
    frame.tree = tree;
    frame.host = host;
    frame.task = task;
    return frame.runtime;
  }

  /** 將犬妖工作的追蹤及傷害接到當前排程。 */
  private createKoboldFrame(
    monster: RuntimeMonster, brain: Brain, tree: TreeBinding, host: BossAttackHost, task: BossAtomTask,
  ): KoboldFrame {
    const runtime: KoboldRuntime = {
      get at() { return frame.task.at; },
      get source() { return frame.monster; },
      target: () => frame.host.target(),
      random: () => {
        const random = frame.tree.randomByHandle.get(frame.task.handle);
        frame.tree.randomByHandle.delete(frame.task.handle);
        return random;
      },
      face: (point) => facePoint(frame.monster, point),
      pose: () => { frame.brain.animStart = frame.task.at; },
      travel: (point) => Object.assign(frame.monster, sweepDash(frame.host.bounds, frame.monster, clampToMap(frame.host.bounds, point))),
      dash: (from, to, durationMs) => {
        const at = frame.task.at;
        frame.brain.motion = { from, to, start: at, end: at + durationMs, kind: 'dash' };
      },
      blades: (value) => { frame.brain.blades = value.length ? value : undefined; },
      moveWarning: (id, point) => this.moveTreeWarning(frame.brain, frame.tree, id, point),
      warn: (warning) => this.warnTreeAtom(frame.brain, frame.tree, frame.host,
        { ...warning, type: 'warn', at: frame.task.at, handle: frame.task.handle, skillKey: frame.task.skillKey }),
      enqueue: (at, job: KoboldJob) => enqueueBossAtom(frame.tree.queue,
        { type: 'kobold', at, handle: frame.task.handle, skillKey: frame.task.skillKey, job }),
      effect: (point, radius, impact) => emitBossImpact(frame.host, point, radius, impact),
      areaEffect: (area, style) => frame.host.emit({ type: 'boss_area_fx', area, style, terrainOverlay: true }),
      hit: (area, damage) => { this.hitTreeArea(frame.monster, frame.host, area, damage, frame.task.skillKey); },
      startFormation: (memberId, to) => {
        const member = memberId === frame.monster.id ? frame.monster : findEncounterUnit(frame.host.geffen, memberId);
        if (!member || member.dead) return false;
        const memberBrain = this.brains.get(member);
        if (!memberBrain) return false;
        const at = frame.task.at;
        memberBrain.animStart = at;
        memberBrain.motion = { from: { x: member.x, y: member.y }, to, start: at, end: at + 320,
          kind: 'dash', source: frame.monster };
        return true;
      },
    };
    const frame = { monster, brain, tree, host, task, runtime };
    return frame;
  }

  /** 移動已顯示的警示及其未來命中。已擷取的快照保留原座標。 */
  private moveTreeWarning(brain: Brain, tree: TreeBinding, id: number, point: Point): void {
    const index = brain.warnings.findIndex((warning) => warning.id === id);
    if (index < 0) return;
    brain.warnings[index] = { ...brain.warnings[index]!, ...point };
    for (let i = 0; i < tree.queue.length; i++) {
      const task = tree.queue[i]!;
      if (task.type !== 'impact' || task.warningId !== id) continue;
      tree.queue[i] = { ...task, area: { ...task.area, ...point } };
      break;
    }
  }

  /** 在投射物到達之前送出節慶素材所需的起訖與飛行資料。 */
  private emitFestivalProjectile(
    host: BossAttackHost, monster: RuntimeMonster, from: Point, to: Point, radius: number, durationMs: number,
    height: number, style: 'mochi' | 'peach', spin: number,
  ): void {
    host.emit({ type: 'boss_festival_projectile', monsterId: monster.id, ...from, targetX: to.x, targetY: to.y,
      radius, durationMs, height, style, spin });
  }

  /** 重用節慶的場地操作。當前工作保留施放來源和影響時間。 */
  private getFestivalRuntime(
    monster: RuntimeMonster, brain: Brain, tree: TreeBinding, host: BossAttackHost, task: BossAtomTask,
  ): FestivalRuntime {
    const frame = this.festivalFrame ??= this.createFestivalFrame(monster, brain, tree, host, task);
    frame.monster = monster;
    frame.brain = brain;
    frame.tree = tree;
    frame.host = host;
    frame.task = task;
    return frame.runtime;
  }

  /** 將節慶工作的地形、搭檔及命中操作接到戰鬥狀態。 */
  private createFestivalFrame(
    monster: RuntimeMonster, brain: Brain, tree: TreeBinding, host: BossAttackHost, task: BossAtomTask,
  ): FestivalFrame {
    const runtime: FestivalRuntime = {
      get at() { return frame.task.at; },
      get source() { return frame.monster; },
      target: () => frame.host.target(),
      safe: (point) => walkableLanding(frame.host.bounds, frame.monster, point),
      random: (last) => {
        const random = frame.tree.randomByHandle.get(frame.task.handle);
        if (last) frame.tree.randomByHandle.delete(frame.task.handle);
        return random;
      },
      peer: (last) => {
        const peer = frame.tree.festivalPeers?.get(frame.task.handle);
        if (!peer) return;
        if (!peer.unit) {
          const geffen = frame.host.geffen;
          peer.unit = geffen?.enemyById ? geffen.enemyById(peer.id) : geffen?.enemies.find(({ id }) => id === peer.id);
        }
        if (last) frame.tree.festivalPeers?.delete(frame.task.handle);
        const point = peer.unit ?? peer.point;
        return { x: point.x, y: point.y };
      },
      dash: (to, durationMs) => {
        const at = frame.task.at;
        const source = frame.monster;
        frame.brain.animStart = at;
        facePoint(source, to);
        frame.brain.motion = { from: { x: source.x, y: source.y }, to, start: at, end: at + durationMs, kind: 'dash' };
        frame.tree.motionHandle = frame.task.handle;
      },
      projectile: (from, to, radius, durationMs, height, style, spin) =>
        this.emitFestivalProjectile(frame.host, frame.monster, from, to, radius, durationMs, height, style, spin),
      warn: (warning) => this.warnTreeAtom(frame.brain, frame.tree, frame.host,
        { ...warning, type: 'warn', at: frame.task.at, handle: frame.task.handle, skillKey: frame.task.skillKey }),
      enqueue: (at, job: FestivalJob) => enqueueBossAtom(frame.tree.queue,
        { type: 'festival', at, handle: frame.task.handle, skillKey: frame.task.skillKey, job }),
      persistMochi: (area) => this.enqueueTreeZone(frame.brain, frame.tree, frame.task, area, 5000, { style: 'mochi' }),
      slow: (factor, durationMs) => frame.host.geffen?.slowPlayer(factor, durationMs),
      areaEffect: (area, style) => frame.host.emit({ type: 'boss_area_fx', area, style, terrainOverlay: true }),
      effect: (point, radius, impact) => emitBossImpact(frame.host, point, radius, impact),
    };
    const frame = { monster, brain, tree, host, task, runtime };
    return frame;
  }

  /** 更新個別地面軌跡，並維持原本的繪製順序。 */
  private setTreeTrace(brain: Brain, id: number, style: BattleBossTrace['style'], areas: readonly BattleBossTraceArea[]): void {
    if (areas.length === 0) {
      brain.traces?.delete(id);
      return;
    }
    const traces = brain.traces ??= new Map();
    traces.set(id, { id, style, areas });
  }

  /** 視野狀態同時只能由一個活躍的墨染控制。 */
  private setInkVision(monster: RuntimeMonster, at: number, durationMs: number): boolean {
    if (durationMs === 0) {
      if (this.inkVision?.source === monster) this.inkVision = undefined;
      return false;
    }
    if (this.inkVision && at < this.inkVision.until) return false;
    this.inkVision = { source: monster, until: at + durationMs };
    return true;
  }

  /** 借用同一組操作推進墨跡，避免在每個 20 ms 工作重建回呼。 */
  private getInkRuntime(
    monster: RuntimeMonster, brain: Brain, tree: TreeBinding, host: BossAttackHost, task: BossAtomTask,
  ): InkRuntime {
    const frame = this.inkFrame ??= this.createInkFrame(monster, brain, tree, host, task);
    frame.monster = monster;
    frame.brain = brain;
    frame.tree = tree;
    frame.host = host;
    frame.task = task;
    return frame.runtime;
  }

  /** 將墨跡操作接到首領實體、碰撞、召喚及場次排程。 */
  private createInkFrame(
    monster: RuntimeMonster, brain: Brain, tree: TreeBinding, host: BossAttackHost, task: BossAtomTask,
  ): InkFrame {
    const runtime: InkRuntime = {
      get at() { return frame.task.at; },
      get source() { return frame.monster; },
      target: () => frame.host.target(),
      safe: (point) => walkableLanding(frame.host.bounds, frame.monster, point),
      random: (last) => {
        const rng = frame.tree.randomByHandle.get(frame.task.handle);
        if (last) frame.tree.randomByHandle.delete(frame.task.handle);
        return rng;
      },
      pose: () => { frame.brain.animStart = frame.task.at; },
      announce: (key) => frame.host.emit({ type: 'announce', key }),
      effect: (point, radius, impact) => emitBossImpact(frame.host, point, radius, impact),
      areaEffect: (area, style) => frame.host.emit({ type: 'boss_area_fx', area, style, terrainOverlay: true }),
      hurt: (factor) => {
        if (frame.host.target()) frame.host.hurt(frame.monster.damage * factor, undefined, undefined, frame.task.skillKey);
      },
      hit: (area, factor) => { this.hitTreeArea(frame.monster, frame.host, area, factor, frame.task.skillKey); },
      heal: (fraction) => { frame.monster.hp = Math.min(frame.monster.maxHp, frame.monster.hp + frame.monster.maxHp * fraction); },
      vision: (durationMs) => this.setInkVision(frame.monster, frame.task.at, durationMs),
      spawn: (defId, point) => {
        const safe = walkableLanding(frame.host.bounds, frame.monster, point);
        if (frame.host.spawn(defId, safe.x, safe.y)) {
          frame.host.emit({ type: 'fx', ...safe, radius: 22, fx: 'fx_smoke', strKey: 'fx_smoke', terrainOverlay: true });
        }
      },
      enqueue: (at, job: InkJob) => enqueueBossAtom(frame.tree.queue,
        { type: 'ink', at, handle: frame.task.handle, skillKey: frame.task.skillKey, job }),
      nextTrace: () => this.nextWarning++,
      trace: (id, style, areas) => this.setTreeTrace(frame.brain, id, style, areas),
      clear: (id) => { frame.brain.traces?.delete(id); },
    };
    const frame = { monster, brain, tree, host, task, runtime };
    return frame;
  }

  /** 產生火區並保存火區消退及每次命中的獨立時刻。 */
  private enqueueTreeFire(brain: Brain, tree: TreeBinding, task: Extract<BossAtomTask, { type: 'impact' }>, duration: number): void {
    const area = { kind: 'circle' as const, x: task.area.x, y: task.area.y, radius: task.area.radius * 0.8 };
    this.enqueueTreeZone(brain, tree, task, area, duration,
      { style: 'fire', damage: { intervalMs: 500, multiplier: task.multiplier * 0.2, delayMs: 150 } });
  }

  /** 保存區域的牽引進度、週期命中與獨立的消退時刻。 */
  private enqueueTreeZone(
    brain: Brain, tree: TreeBinding, task: Pick<BossAtomTask, 'at' | 'handle' | 'skillKey'>,
    area: Extract<BattleBossArea, { kind: 'circle' }>, duration: number, spec: PersistentArea,
  ): void {
    const { at, handle, skillKey } = task;
    const { style, pull, slow, damage } = spec;
    const id = this.nextWarning++;
    const endsAt = at + duration;
    brain.zones.push({ ...area, id, style, pull, slow, pulledAt: at, totalMs: duration, endsAt });
    if (damage) {
      const { intervalMs, multiplier, delayMs = 0 } = damage;
      for (let ms = intervalMs; ms <= duration; ms += intervalMs) {
        enqueueBossAtom(tree.queue, { type: 'zoneHit', at: at + (ms + delayMs), handle, area, multiplier, skillKey });
      }
    }
    enqueueBossAtom(tree.queue, { type: 'zoneEnd', at: endsAt, handle, zoneId: id });
  }

  /** 依識別碼清除已結束或取消的火區。 */
  private removeTreeZone(brain: Brain, id: number): void {
    for (let i = 0; i < brain.zones.length; i++) {
      if (brain.zones[i]!.id !== id) continue;
      brain.zones.splice(i, 1);
      return;
    }
  }

  /** 以目前的存活及座標結算地面招式，並保留原施放的傷害來源。 */
  private hitTreeArea(
    monster: RuntimeMonster, host: BossAttackHost, area: BattleBossArea, multiplier: number, skillKey?: string,
  ): boolean {
    const target = host.target();
    if (!monster.dead && target && multiplier > 0 && isInsideBossArea(area, target.x, target.y)) {
      host.hurt(monster.damage * multiplier, undefined, undefined, skillKey);
      return true;
    }
    return false;
  }

  /** 在隱身或瞬移位置播放地面煙霧。 */
  private shadowSmoke(host: BossAttackHost, point: Point, radius: number): void {
    const area = { kind: 'circle', x: point.x, y: point.y, radius } as const;
    host.emit({ type: 'boss_area_fx', area, style: 'shadow_smoke', terrainOverlay: true });
  }

  /** 推進哥布林王座的階段，並在頭目落地時結算範圍攻擊。 */
  private updateThrone(monster: RuntimeMonster, brain: Brain, throne: GoblinThrone, host: BossAttackHost): boolean {
    return advanceGoblinThrone(throne, monster, {
      nowMs: host.nowMs,
      busyUntil: brain.throneBusyUntil ?? 0,
      seed: this.seed,
      aim: () => host.target(),
      startMvpClock: () => host.startThroneClock?.(),
      announce: (nameKey) => this.announceCast(monster, host, nameKey),
      safe: (target) => walkableLanding(host.bounds, monster, target),
      volley: (waves) => {
        const fallback = host.target();
        const tree = brain.tree;
        if (tree) {
          // 外圈箭雨的落點有獨立亂數，舊控制器仍會在接受施放時消耗一次場次亂數。
          this.rng();
          const handle = this.nextHandle++;
          for (const wave of waves) enqueueBossAtom(tree.queue,
            { type: 'goblin', at: host.nowMs + wave.delayMs, handle, job: { kind: 'volley', wave, fallback } });
        } else {
          this.cast(monster, brain, host, (cast) => {
            for (const wave of waves) cast.at(wave.delayMs, () => {
              for (const area of throneVolleyAreas(wave, cast.aim())) {
                cast.warn(area, wave.kind === 'salvo' ? 1500 : 1700, 1.4, { areaFx: 'arrows' });
              }
            });
            return 0;
          }, fallback ?? monster);
        }
        this.advance(monster, brain, host);
      },
      impact: (center, damage) => {
        host.emit({
          type: 'boss_area_fx', area: { kind: 'circle', ...center, radius: 140 }, style: 'guards', terrainOverlay: true,
        });
        host.emit({ type: 'fx', ...center, radius: 140, fx: 'fx_smoke', strKey: 'fx_smoke', terrainOverlay: true });
        host.emit({ type: 'sfx', sound: 'hammerfall', volume: 0.4, limit: 3 });
        host.emit({ type: 'shake', durationMs: 220, magnitude: 5 });
        const player = host.target();
        if (damage > 0 && player && isInsideBossArea({ kind: 'circle', ...center, radius: 140 }, player.x, player.y)) {
          host.hurt(monster.damage * damage);
        }
      },
    });
  }

  /** 依原有順序過濾招式並初始化冷卻。 */
  private createBrain(
    monster: RuntimeMonster, now: number, allowSummons: boolean, endless: boolean, allowFieldOnlyAttacks: boolean, tier3 = false,
    fieldStageId?: string,
  ): Brain {
    const registered = registeredTree(monster.defId, this.treeRules, endless, fieldStageId);
    const catalog = bossAttackDefinitions(monster.defId, tier3, registered ? this.treeRules : 0);
    const attacks = catalog.filter((attack) =>
      (allowSummons || !attack.summon) && (allowFieldOnlyAttacks || !attack.fieldOnly)
      && (!attack.fieldStageId || attack.fieldStageId === fieldStageId));
    const born = Math.min(now, monster.bornAtSec * 1000);
    const tree = registered && this.createTreeBinding(registered, catalog, attacks, born);
    if (tree && attacks.some((attack) => attack.tier3)) tree.geffenTier3 = true;
    return {
      attacks,
      phases: bossPhaseDefinitions(monster.defId, endless),
      readyAt: attacks.map(() => born + this.rng() * 3000),
      pending: [], warnings: [], zones: [],
      tree,
      globalReadyAt: born + 2500, lockedUntil: 0, animStart: -Infinity, elevation: 0,
    };
  }

  /** 載入首領的候選索引。被模式過濾的技能在編譯時略過。 */
  private createTreeBinding(
    registered: RegisteredBossTree, catalog: readonly BossAttack[], attacks: readonly BossAttack[], born: number,
  ): TreeBinding {
    const attackIndexes = new Map(registered.definition.attacks.map(({ id, legacySlot }) =>
      [id, attacks.indexOf(catalog[legacySlot]!)])
    );
    let compiled: CompiledSelector | undefined;
    if (registered.selector) {
      const order = [];
      let maxRange = 0;
      for (const node of registered.selector.candidates) {
        const index = attackIndexes.get(node.attack)!;
        const attack = attacks[index];
        if (!attack) continue;
        order.push({ program: registered.programs.get(node.attack)!, index, attack });
        maxRange = Math.max(maxRange, attack.range);
      }
      compiled = { order, maxRange, script: registered.selector.script };
    }
    return {
      state: new BossTreeState(registered.tree), programs: registered.programs, attackIndexes,
      phases: registered.definition.phases ?? noPhases, summon: registered.summon, randomByHandle: new Map(),
      queue: [], phaseAt: born, running: false, compiled,
    };
  }

  /** 啟動首領招式，並為這次施放保存後續命中使用的名稱。 */
  private startCast(
    monster: RuntimeMonster, brain: Brain, host: BossAttackHost, attack: BossPhaseAttack | BossAttack, target: Point,
  ): boolean {
    this.announceCast(monster, host, attack.nameKey);
    const lockMs = this.cast(monster, brain, host, attack.run, target, attack.nameKey);
    brain.lockedUntil = host.nowMs + lockMs;
    if (brain.throne) {
      const busyMs = 'throneBusyMs' in attack ? attack.throneBusyMs ?? lockMs : lockMs;
      brain.throneBusyUntil = host.nowMs + busyMs;
    }
    this.advance(monster, brain, host);
    return lockMs > 0;
  }

  private announceCast(monster: RuntimeMonster, host: BossAttackHost, nameKey: string): void {
    host.emit({ type: 'boss_cast', monsterId: monster.id, nameKey });
    const sound = BOSS_CAST_SOUNDS.get(monster.defId);
    if (sound) host.emit({ type: 'sfx', sound, volume: 0.45, limit: 2 });
  }

  /** 先處理到期工作，再推進剩餘的移動與牽引。 */
  private advance(monster: RuntimeMonster, brain: Brain, host: BossAttackHost): void {
    if ((brain.tree?.queue[0]?.at ?? Infinity) <= host.nowMs) this.advanceTreeAtoms(monster, brain, brain.tree!, host);
    while (!monster.dead && brain.pending[0] && brain.pending[0].at <= host.nowMs) {
      const action = brain.pending.shift()!;
      advanceMotion(monster, brain, host.bounds, action.at);
      this.advanceZonePull(brain, host, action.at);
      action.run();
    }
    if (!monster.dead) {
      advanceMotion(monster, brain, host.bounds, host.nowMs);
      this.advanceZonePull(brain, host, host.nowMs);
    }
  }

  private advanceZonePull(brain: Brain, host: BossAttackHost, now: number): void {
    if (!host.pullPlayer) return;
    for (const zone of brain.zones) {
      if (zone.slow && now < zone.endsAt) {
        const aim = host.target();
        if (aim && isInsideBossArea({ kind: 'circle', x: zone.x, y: zone.y, radius: zone.radius }, aim.x, aim.y)) {
          host.geffen?.slowPlayer(zone.slow);
        }
      }
      if (!zone.pull) continue;
      const end = Math.min(now, zone.endsAt);
      const elapsed = end - zone.pulledAt;
      if (elapsed <= 0) continue;
      zone.pulledAt = end;
      const player = host.target();
      if (!player) continue;
      const dx = zone.x - player.x;
      const dy = zone.y - player.y;
      const distance = Math.hypot(dx, dy);
      if (distance <= 0 || distance > zone.radius || distance < zone.pull.innerRadius) continue;
      const travel = Math.min(distance, zone.pull.speed * (1.3 - 0.6 * distance / zone.radius) * elapsed / 1000);
      host.pullPlayer({ x: player.x + dx / distance * travel, y: player.y + dy / distance * travel });
    }
  }

  /** 為一次招式建立場地查詢和延遲動作介面。 */
  private cast(
    monster: RuntimeMonster, brain: Brain, host: BossAttackHost, run: Factory, target: Point, skillKey?: string,
  ): number {
    const rng = createMulberry32(Math.floor(this.rng() * 0x80000000));
    let at = host.nowMs;
    // 延遲動作需要這一幀的玩家座標。位置、存活狀態與輸出由 host 查詢。
    /** 將命中特效轉成繪製事件，素材載入由畫面層處理。 */
    const effect = (point: Point, radius: number, impact: Impact) => emitBossImpact(host, point, radius, impact);
    const schedule = (delayMs: number, run: () => void) => {
      const time = at + delayMs;
      brain.pending.push({
        at: time,
        run: () => {
          at = time;
          run();
        },
      });
      brain.pending.sort((first, second) => first.at - second.at);
    };
    const hitArea = (
      area: BattleBossArea, damage: BossDamage, shouldHit?: () => boolean, onHit?: () => void,
    ) => {
      const player = host.target();
      if (!player || !isInsideBossArea(area, player.x, player.y) || (shouldHit && !shouldHit())) return;
      if (typeof damage === 'number') {
        if (damage > 0) host.hurt(monster.damage * damage, undefined, undefined, skillKey);
      } else {
        this.hitBossTrueDamage(monster, host, at, damage.maxHpFraction, skillKey);
      }
      onHit?.();
    };
    const safePoint = (target: Point) => walkableLanding(host.bounds, monster, target);
    const during: BossCast['during'] = (duration, action) => {
      let elapsed = 0;
      const next = () => {
        const dt = Math.min(20, duration - elapsed);
        if (dt <= 0) return;
        schedule(dt, () => {
          elapsed += dt;
          action(elapsed, dt);
          next();
        });
      };
      next();
    };
    /** 在招式作用區域的地面繪製層播放瞬間效果。 */
    const areaEffect: BossCast['areaEffect'] = (area, style) => {
      host.emit({ type: 'boss_area_fx', area, style, terrainOverlay: true });
    };
    const summonAt = (defId: string, point: Point) => {
      if (host.spawn(defId, point.x, point.y)) {
        host.emit({ type: 'fx', ...point, radius: 22, fx: 'fx_smoke', strKey: 'fx_smoke', terrainOverlay: true });
      }
    };
    const cast: BossCast = {
      rng,
      origin: () => ({ x: monster.x, y: monster.y }),
      aim: () => host.target() ?? target,
      liveAim: () => host.target(),
      healthRatio: () => monster.hp / monster.maxHp,
      maxHp: () => monster.maxHp,
      healFraction: (fraction) => { monster.hp = Math.min(monster.maxHp, monster.hp + monster.maxHp * fraction); },
      harmPlayer: (multiplier) => { if (host.target()) host.hurt(monster.damage * multiplier, undefined, undefined, skillKey); },
      inkVision: (durationMs) => this.setInkVision(monster, at, durationMs),
      baseRadius: () => monster.def.radius,
      groupPeer: () => {
        const peer = findGroupPeer(monster, host);
        return peer && (() => ({ x: peer.x, y: peer.y }));
      },
      face: (point) => {
        if (point.x !== monster.x || point.y !== monster.y) {
          monster.facingX = point.x - monster.x;
          monster.facingY = point.y - monster.y;
        }
      },
      attack: () => { brain.animStart = at; },
      poseGroup: (ids) => {
        const aim = cast.aim();
        for (const ally of host.geffen?.enemies ?? []) {
          if (ally.dead || !ids.has(ally.defId)) continue;
          const allyBrain = this.brains.get(ally);
          if (allyBrain) allyBrain.animStart = at;
          if (ally.x !== aim.x) ally.facingX = aim.x > ally.x ? 1 : -1;
        }
      },
      at: schedule,
      warn: (area, windupMs, damage, impact, onImpact, shouldHit, onHit) => {
        const id = this.nextWarning++;
        const makeWarning = (): Warning => ({
          ...area, id, endsAt: at + windupMs, totalMs: impact?.progressMs ?? windupMs,
          fx: impact?.fx ?? '', tint: impact?.tint,
        });
        brain.warnings.push(makeWarning());
        const indexOf = () => brain.warnings.findIndex((warning) => warning.id === id);
        schedule(windupMs, () => {
          const index = indexOf();
          if (index < 0) return;
          brain.warnings.splice(index, 1);
          onImpact?.();
          if (impact?.areaFx) areaEffect(area, impact.areaFx);
          if (impact) effect(area, area.radius, impact);
          if (!monster.dead) hitArea(area, damage, shouldHit, onHit);
        });
        return {
          move: (point) => {
            const index = indexOf();
            if (index < 0) return;
            area = { ...area, ...point };
            brain.warnings[index] = { ...brain.warnings[index]!, ...point };
          },
          cancel: () => {
            const index = indexOf();
            if (index >= 0) brain.warnings.splice(index, 1);
          },
        };
      },
      isWalkable: (point) => host.bounds.isWalkable?.(point.x, point.y) ?? true,
      groundChargeDistance: (origin, angle, length) => groundChargeDistance(host.bounds, origin, angle, length),
      clearLine: (origin, target) => hasWalkableLine(host.bounds.isWalkable, origin.x, origin.y, target.x, target.y, host.bounds.walkCells),
      jumpLanding: safePoint,
      hit: hitArea,
      during,
      travel: (to) => Object.assign(monster, sweepDash(host.bounds, monster, clampToMap(host.bounds, to))),
      flight: (remaining, elevation, opacity) => {
        brain.flight = remaining > 0 ? { until: at + remaining, elevation, opacity } : undefined;
      },
      blades: (slots) => { brain.blades = slots.length ? slots : undefined; },
      trace: (style) => {
        const id = this.nextWarning++;
        return (areas) => {
          if (areas.length === 0) brain.traces?.delete(id);
          else {
            brain.traces ??= new Map();
            brain.traces.set(id, { id, style, areas });
          }
        };
      },
      movePlayer: (point) => {
        const player = host.target();
        if (player) host.pullPlayer?.(sweepDash(host.bounds, player, point));
      },
      slowPlayer: (factor, durationMs) => host.geffen?.slowPlayer(factor, durationMs),
      inflictPlayerStatus: (statusId, chance) => host.inflictPlayerStatus?.(statusId, chance),
      pushPlayer: (angle, distance, duration) => {
        let traveled = 0;
        during(duration, (elapsed) => {
          const player = host.target();
          const total = distance * (1 - (1 - elapsed / duration) ** 2);
          if (player) host.pullPlayer?.(sweepDash(host.bounds, player, {
            x: player.x + Math.cos(angle) * (total - traveled),
            y: player.y + Math.sin(angle) * (total - traveled),
          }));
          traveled = total;
        });
      },
      venom: (multiplier, duration) => {
        if (this.venom && this.venom.until > at) {
          this.venom.until = Math.max(this.venom.until, at + duration);
          return;
        }
        const venom = { source: monster, until: at + duration };
        this.venom = venom;
        const tick = () => {
          const player = host.target();
          if (this.venom !== venom || at >= venom.until || !player) return;
          host.hurt(monster.damage * multiplier, undefined, undefined, skillKey);
          areaEffect({ kind: 'circle', ...player, radius: 22 }, 'venom');
          schedule(500, tick);
        };
        schedule(500, tick);
      },
      spawnMinion: (id, point) => host.geffen?.spawnMinion(id, safePoint(point)),
      despawnMinion: (minion) => host.geffen?.despawnMinion(minion),
      announce: (key) => host.emit({ type: 'announce', key }),
      reactiveGuard: (duration, counter) => {
        brain.riposte = { until: at + duration, healTo: monster.hp, readyAt: at, counter: (now) => {
          at = now;
          counter();
        } };
      },
      rally: () => this.geffen.startRally(monster, host, rng, safePoint),
      duel: () => this.geffen.startDuel(monster, cast.aim(), host, safePoint),
      banner: () => this.geffen.startBanner(monster, cast.aim(), host, safePoint),
      formation: (angle, length, width, gap, windupMs, damage) => {
        const origin = cast.origin();
        const allies = host.geffen?.enemies.filter((m) =>
          m !== monster && !m.dead && m.tier !== MonsterTier.Normal && m.def.group === monster.def.group) ?? [];
        const start = at;
        [monster, ...allies].forEach((member, index) => {
          let allyBrain = this.brains.get(member);
          if (!allyBrain) {
            allyBrain = this.createBrain(member, host.nowMs, host.allowSummons, host.endless,
              host.allowFieldOnlyAttacks !== false, host.geffen?.tier3 ?? false, host.fieldStageId);
            this.brains.set(member, allyBrain);
          }
          const motionBrain = allyBrain;
          const lateral = (index % 2 ? 1 : -1) * Math.ceil(index / 2) * (width + gap);
          const from = safePoint({ x: origin.x - Math.sin(angle) * lateral, y: origin.y + Math.cos(angle) * lateral });
          const to = { x: from.x + Math.cos(angle) * length, y: from.y + Math.sin(angle) * length };
          member.facingX = Math.cos(angle) >= 0 ? 1 : -1;
          motionBrain.formation = { source: monster, until: start + windupMs + 620 };
          motionBrain.motion = {
            from: { x: member.x, y: member.y }, to: from, start, end: start + Math.min(450, windupMs / 2),
            kind: 'dash', source: monster,
          };
          const area = { kind: 'line', ...from, radius: length, width, angle } as const;
          cast.warn(area, windupMs, 0, undefined, () => {
            if (member.dead) return;
            motionBrain.animStart = at;
            motionBrain.motion = {
              from: { x: member.x, y: member.y }, to, start: at, end: at + 320, kind: 'dash', source: monster,
            };
            areaEffect(area, 'charge');
            if (index === 0) effect(from, width, { sound: 'hammerfall', volume: 0.3, limit: 3 });
          }, undefined, () => {
            if (!member.dead) host.hurt(member.damage * damage, false, member, skillKey);
          });
        });
      },
      move: (from, to, delayMs, durationMs, kind, jumpHeight) => {
        brain.motion = { from, to, start: at + delayMs, end: at + delayMs + durationMs, kind, jumpHeight };
      },
      fade: (from, to, durationMs) => { brain.fade = { start: at, durationMs, from, to }; },
      blinkNearTarget: (minRadius, maxRadius, attempts) => {
        const point = blinkPoint(host.bounds, host.target() ?? target, rng, minRadius, maxRadius, attempts);
        monster.x = point.x;
        monster.y = point.y;
        return point;
      },
      burrow: (durationMs, sinkMs) => { brain.burrow = { until: at + durationMs, start: at, sinkMs }; },
      surface: (target, sinkMs) => {
        const point = clampToMap(host.bounds, target);
        monster.x = point.x;
        monster.y = point.y;
        brain.burrow = sinkMs !== undefined && brain.burrow
          ? { ...brain.burrow, start: at, sinkMs }
          : undefined;
      },
      guard: (durationMs, reduction) => {
        brain.guard = durationMs > 0 ? { until: at + durationMs, reduction } : undefined;
      },
      effect,
      areaEffect,
      persist: (area, durationMs, spec) => {
        const id = this.nextWarning++;
        brain.zones.push({
          ...area, id, style: spec.style, pull: spec.pull, slow: spec.slow, pulledAt: at, totalMs: durationMs, endsAt: at + durationMs,
        });
        if (spec.damage) {
          const { intervalMs, multiplier, delayMs = 0 } = spec.damage;
          for (let ms = intervalMs; ms <= durationMs; ms += intervalMs) {
            schedule(ms + delayMs, () => hitArea(area, multiplier));
          }
        }
        schedule(durationMs, () => {
          brain.zones.splice(brain.zones.findIndex((zone) => zone.id === id), 1);
        });
      },
      bubble: (from, to, radius, durationMs) => {
        host.emit({ type: 'boss_bubble', ...from, targetX: to.x, targetY: to.y, radius, durationMs });
      },
      festivalProjectile: (from, to, radius, durationMs, height, style, spin) =>
        this.emitFestivalProjectile(host, monster, from, to, radius, durationMs, height, style, spin),
      ember: (target, offset, height, radius, style) => host.emit({
        type: 'boss_ember', monsterId: monster.id, x: target.x + offset.x, y: target.y + offset.y,
        targetX: target.x, targetY: target.y, height, radius, durationMs: 520,
        ...(style && { style }),
      }),
      moonBell: (durationMs, sealed) => {
        brain.bell = startMoonBell(cast.aim(), rng, durationMs, sealed, host);
        effect(cast.origin(), 45, { fx: 'fx_smoke' });
        return durationMs + MOON_BELL_RECOVERY_MS;
      },
      summonAt: (id, point) => summonAt(id, safePoint(point)),
      summon: (spec) => summonBossMinions(monster, host, spec, rng),
    };
    return run(cast);
  }
}
