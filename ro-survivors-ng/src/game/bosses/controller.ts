import { bossAttackRate } from '../monsters/monster.constants';
import { phaseThreshold, timedBossProgram } from './boss-phases';
import { inferBladeHandle, showBlades } from './resolution/cast-resources';
import { planMonsterSplit, MONSTER_SUMMON_SPECS, type MonsterSummonSpec } from '../monsters/monster-behaviors.rules';
import { MonsterTier } from '../monsters/monster.constants';
import type {
  BossProgram, BossProgramNode, BossTreeAction, BossTreeCondition, BossTreePhase,
} from '../monsters/boss-trees.schema';
import type { RunSnapshotV1 } from '../saves/run-session/run-snapshot';
import type { BattleBossArea } from '../events/combat';
import type { BattleBossTrace, BattleBossTraceArea } from './telegraph';
import type { BattleMonsterState } from '../monsters/monster-state';
import { createMulberry32, groundChargeDistance, nearestWalkablePoint } from '@engine';
import { nonNegativeNumber, snapshotRecord } from '../saves/run-session/pyramid-snapshot';
import { isTideElite } from './deep_tide_rift/encounter';
import { isShamanCaster, type RuntimeMonster } from '../spawning/wave-spawner';
import { BOSS_CAST_SOUNDS } from './catalog';
import type { Impact, PersistentArea, Point } from './cast';
import { captureFestivalPeers, festivalProjectileEvent, festivalWoodBurst, findFestivalPeer } from '../modes/festival';
import { fieldCircle, isInsideBossArea } from './geometry';
import { BossTreeState, TreeStatus, bossWaitMs, holdsBossMovement, type BossTreeHost } from './behavior-tree';
import { startBossProgram } from './boss-atom-executor';
import { enqueueBossAtom, type BossAtomTask } from './boss-atom-queue';
import {
  bossTreeSnapshotSchema, captureBossTask, restoreLegacyBossTasks, type BossDirectorSnapshot, type BossTreeSnapshot,
} from './boss-tree-snapshot';
import {
  advanceGoblinThrone, createGoblinThrone, goblinThroneView, holdThronePerch, restoreGoblinThrone, throneElevation,
  throneLandingArea, type GoblinThrone,
} from './goblin_throne/encounter';
import { GeffenEncounter, type GeffenCombatHost } from './geffen/geffen-encounter';
import {
  advanceMoonBell, captureMoonBell, MOON_BELL_RECOVERY_MS, moonBellView, restoreMoonBell, startMoonBell,
} from './moon-bell';
import {
  type BossAttackHost, type TreeBinding, type CompiledSelector, type Brain, BossBattleState,
} from './boss-state';
import { noPhases, registeredTree, createBrain } from './boss-brain';
import { clampToMap, walkableLanding, sweepDash, facePoint } from './resolution/movement';
import { cancelTraceTask } from './trace-cleanup';
import { emitBossImpact, setTreeTrace } from './resolution/effects';
import { registerTreeWarning, removeTreeWarning, warnTreeAtom } from './resolution/warnings';
import { queueGoblinJump } from './resolution/goblin';
import { restoreFormation, poseKobolds, queueKoboldFormation } from './resolution/kobold';
import { enqueueTreeZone, removeTreeZone } from './resolution/zones';
import { startTimeline, validateContinuations } from './resolution/timeline';
import { advanceBossTimeline } from './resolution/scheduler';

/** 選招與施放共用狩獵版本，避免在舊版射程外空放衝鋒。 */
function attackRange(attack: BossProgram, host: BossAttackHost): number {
  return host.huntVersion === 2 && attack.huntCharge ? attack.huntCharge.length : attack.range;
}

/** 只提供畫面需要的首領狀態。 */
type BossView = Pick<BattleMonsterState, 'bossTelegraphs' | 'bossZones' | 'bossBurrowed' | 'bossOpacity'
  | 'bossGuardMs' | 'bossGuardHitMs' | 'bossElevation' | 'bossAttackAnimMs' | 'moonBell'
  | 'bossInkVision' | 'bossDuel' | 'bossBanner' | 'bossBlades' | 'bossTraces' | 'goblinThrone'>;

/** 樹本步使用的戰況及戰鬥輸出。每個控制器重用同一份檢視。 */
interface TreeFrame {
  monster: RuntimeMonster;
  brain: Brain;
  tree: TreeBinding;
  host: BossAttackHost;
  target?: Point;
  distance: number;
  phaseIndex: number;
  canSelect: boolean;
  hold: boolean;
}

/** 判斷硬控狀態是否阻止首領開始施放。 */
function controlled(monster: RuntimeMonster): boolean {
  const { stunMs, freezeMs, petrifyMs } = monster.statuses;
  return stunMs > 0 || freezeMs > 0 || petrifyMs > 0;
}

/** 使用同一個召喚規則，保留亂數抽取、站位及音效的順序。 */
function summonBossMinions(monster: RuntimeMonster, host: BossAttackHost, spec: MonsterSummonSpec, rng: () => number): void {
  if (host.bossPhaseRules) {
    if (!host.allowSummons) return;
    if (spec.maxAlive !== undefined) {
      const remaining = spec.maxAlive - (host.countMinions?.(monster) ?? 0);
      if (remaining <= 0) return;
      if (remaining < spec.count) spec = { ...spec, count: remaining };
    }
  }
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

/** 原作 $p：每隻頭目維護獨立的冷卻、施放鎖及尚未結算的招式。 */
export class BossAttackController {
  private battle = new BossBattleState();
  private nextHandle = 1;
  private treeFrame?: TreeFrame;
  private readonly readyTreeAttacks = new Uint8Array(16);
  private readonly treeHost: BossTreeHost;

  /** 建立可重用的行為樹接點。舊控制器的入口與效果順序相同。 */
  constructor() {
    /** 僅在行為樹執行期間借用本步戰況。 */
    const current = () => this.treeFrame!;
    this.treeHost = {
      /** 以場地時鐘判斷工作是否到期。 */
      get now() { return current().host.nowMs; },
      /** 讀取本步已生效的首領階段。 */
      get phase() { return current().phaseIndex; },
      random: () => this.battle.rng(),
      condition: (node) => this.treeCondition(node, current()),
      canStart: (node) => this.canStartTreeAction(node, current()),
      start: (node) => this.startTreeAction(node, current()),
      pending: (handle) => this.treeActionPending(current().tree, handle),
      cancel: (handle) => this.cancelTreeAction(current(), handle),
      waitMs: bossWaitMs,
      onRunning: (node) => { if (holdsBossMovement(node)) current().hold = true; },
    };
  }
  private seed = 0;
  private resumedThrones = new WeakMap<RuntimeMonster, GoblinThrone>();
  private geffen = new GeffenEncounter(sweepDash);
  private readonly groupReadyAt = new Map<string, number>();

  /** 用場次種子初始化首領的亂數及排程。 */
  reset(seed: number): void {
    this.battle = new BossBattleState();
    this.resumedThrones = new WeakMap();
    this.seed = seed;
    this.battle.rng = createMulberry32(seed ^ 0xb055a77a);
    this.nextHandle = 1;
    this.treeFrame = undefined;
    this.geffen = new GeffenEncounter(sweepDash);
    this.groupReadyAt.clear();
  }

  /** 移除首領，連同擁有的待執行命中和預警一併釋放。 */
  cancel(monster: RuntimeMonster): void {
    this.battle.cancel(monster);
    this.resumedThrones.delete(monster);
    this.geffen.cancel(monster);
  }

  /** 判斷潛地、飛行、階段保護或遭遇戰腳本是否讓首領暫時無法被選取。 */
  isHidden(monster: RuntimeMonster, now: number): boolean {
    const brain = this.battle.brains.get(monster);
    const throne = brain?.throne ?? this.resumedThrones.get(monster);
    return (monster.phaseGuardUntilMs ?? 0) > now || (brain?.burrow?.until ?? 0) > now || (brain?.flight?.until ?? 0) > now
      || Boolean(brain?.bell && !brain.bell.tolled) || Boolean(throne && throne.mode !== 'fight');
  }

  /** 保存頭目及施法者仍有效的施放鎖與招式冷卻，不保留已失效的畫面事件。 */
  snapshotPyramidBrain(monster: RuntimeMonster, now: number) {
    const brain = this.battle.brains.get(monster);
    return {
      hitGrace: Math.max(0, (this.battle.trueDamageReadyAt.get(monster) ?? now) - now) / 1000,
      ...(brain && {
        gcd: Math.max(0, brain.globalReadyAt - now) / 1000,
        busy: Math.max(0, brain.lockedUntil - now) / 1000,
        cooldowns: brain.attacks.map((attack, index) => ({
          skill: attack.nameKey, remaining: Math.max(0, (brain.readyAt[index] ?? now) - now) / 1000,
        })),
      }),
    };
  }

  /** 恢復尚未建立首領樹的怪物所保存的真實傷害保護。 */
  restorePyramidHitGrace(monster: RuntimeMonster, raw: unknown, now: number): void {
    const saved = snapshotRecord(raw);
    if (saved?.['v'] !== 1 || (monster.tier === MonsterTier.Normal && !isShamanCaster(monster))) return;
    const grace = Math.min(3, nonNegativeNumber(saved['hitGrace']));
    if (grace > 0) this.battle.trueDamageReadyAt.set(monster, now + grace * 1000);
  }

  /** 保存與仍存活的守衛關聯的月鈴狀態。 */
  snapshotBell(monster: RuntimeMonster, indexOf: (monster: RuntimeMonster) => number) {
    const bell = this.battle.brains.get(monster)?.bell;
    return bell && captureMoonBell(bell, indexOf);
  }

  /** 從存檔接回守衛與月鈴，並將施放鎖延伸至恢復期結束。 */
  resumeBell(
    monster: RuntimeMonster, raw: RunSnapshotV1['bosses'][number]['moonBell'], now: number,
    bosses: readonly (RuntimeMonster | undefined)[], endless: boolean,
  ): void {
    if (monster.defId !== 'moonlight') return;
    const bell = restoreMoonBell(raw, now, bosses);
    if (!bell) return;
    const existing = this.battle.brains.get(monster);
    if (existing?.tree) {
      bell.lastTick = existing.tree.bellLastTick ?? now;
      existing.bell = bell;
      return;
    }
    const brain = createBrain(this.battle, monster, now, !endless, endless, !endless);
    brain.bell = bell;
    brain.lockedUntil = bell.endsAt + MOON_BELL_RECOVERY_MS;
    this.battle.brains.set(monster, brain);
  }

  /** 判斷目前的王座階段是否暫停生成魔物。 */
  throneHoldsSpawns(monster: RuntimeMonster): boolean {
    const throne = this.battle.brains.get(monster)?.throne ?? this.resumedThrones.get(monster);
    return Boolean(throne && throne.mode !== 'perch');
  }

  /** 複製王座狀態，避免後續更新改動已擷取的存檔。 */
  snapshotThrone(monster: RuntimeMonster): GoblinThrone | undefined {
    const throne = this.battle.brains.get(monster)?.throne ?? this.resumedThrones.get(monster);
    return throne && { ...throne };
  }

  /** 還原王座時鐘。已建立行為樹時直接接回同一隻首領。 */
  resumeThrone(monster: RuntimeMonster, saved: unknown): void {
    if (monster.defId !== 'goblin_king_t') return;
    const throne = restoreGoblinThrone(saved);
    if (!throne) return;
    const brain = this.battle.brains.get(monster);
    if (brain) brain.throne = throne;
    else this.resumedThrones.set(monster, throne);
  }

  /** 依首領是否已有行為樹擷取吉芬遭遇戰狀態。 */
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
    const brain = this.battle.brains.get(monster);
    const guard = brain?.reactiveGuard;
    if (guard && now < guard.until && monster.hp > 0 && monster.hp < guard.healTo) {
      monster.hp = guard.healTo;
      if (now >= guard.readyAt && brain.tree) {
        guard.readyAt = now + 1000;
        const warningId = this.battle.nextWarning++;
        const work = { type: 'impact', at: now + 650, handle: guard.handle, warningId, skillKey: guard.skillKey,
          area: fieldCircle({ x: monster.x, y: monster.y }, 200), windupMs: 650, multiplier: 2.6, fx: 'dust', pose: true } as const;
        registerTreeWarning(brain, work, warningId, work.at);
        enqueueBossAtom(brain.tree.queue, work);
      }
      return;
    }

  }

  /** 回傳有效的防禦減傷比例。犬妖首領取兩種防禦效果的較大值。 */
  guardReduction(monster: RuntimeMonster, now: number): number {
    const guard = this.battle.brains.get(monster)?.guard;
    const reduction = guard && guard.until > now ? guard.reduction : 0;
    return monster.defId === 'kobold_leader' ? Math.max(this.geffen.guard(monster), reduction) : reduction;
  }

  /** 防禦生效時記錄命中時刻，供畫面顯示格擋效果。 */
  markGuardHit(monster: RuntimeMonster, now: number): void {
    const brain = this.battle.brains.get(monster);
    if (brain && this.guardReduction(monster, now) > 0) brain.guardHitAt = now;
  }

  /** 提供有專用招式的怪物目前預警與演出。 */
  view(monster: RuntimeMonster, now: number): BossView | undefined {
    if (monster.dead || (monster.tier === MonsterTier.Normal && !isShamanCaster(monster) && !isTideElite(monster))) return undefined;
    const isLeader = monster.defId === 'kobold_leader';
    const bossDuel = isLeader ? this.geffen.duelView(monster, now) : undefined;
    const bossBanner = isLeader ? this.geffen.bannerView(monster) : undefined;
    const visibleGuardMs = isLeader && this.geffen.guard(monster) > 0
      ? 1e9 : Math.max(0, (monster.phaseGuardUntilMs ?? 0) - now);
    const brain = this.battle.brains.get(monster);
    const throne = brain?.throne ?? this.resumedThrones.get(monster);
    const goblinThrone = throne && goblinThroneView(throne);
    const landing = throne && throneLandingArea(throne, now);
    const landingWarning = landing && { ...landing.area, id: -monster.id, totalMs: 1300, remainingMs: landing.remainingMs, fx: '' };
    if (!brain) return bossDuel || visibleGuardMs || throne ? {
      bossDuel, bossGuardMs: visibleGuardMs, goblinThrone, bossElevation: throne ? throneElevation(throne, now) : undefined,
      bossTelegraphs: landingWarning ? [landingWarning] : [],
    } : undefined;
    const animMs = now - brain.animStart;
    const burrow = brain.burrow;
    const sunk = burrow ? Math.min(1, (now - burrow.start) / burrow.sinkMs) : 0;
    const fade = brain.fade;
    const opacity = fade ? fade.from + (fade.to - fade.from) * Math.min(1, (now - fade.start) / fade.durationMs) : 1;
    const guardMs = Math.max(0, (brain.guard?.until ?? 0) - now, (brain.reactiveGuard?.until ?? 0) - now,
      visibleGuardMs);
    const bell = brain.bell;
    const bellOpacity = !bell ? 1 : bell.tolled
      ? Math.min(1, (now - bell.endsAt) / 300)
      : Math.max(0, 1 - (now - bell.startsAt) / 300);
    return {
      moonBell: bell && moonBellView(bell, now),
      bossDuel,
      bossBanner,
      bossInkVision: this.battle.inkVision?.source === monster && now < this.battle.inkVision.until,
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
    let brain = this.battle.brains.get(monster);
    if (!brain) {
      brain = createBrain(this.battle, monster, now, host.allowSummons, host.endless,
        host.allowFieldOnlyAttacks !== false, host.geffen?.tier3 ?? false, host.fieldStageId);
      if (!brain.tree || (!brain.attacks.length && !brain.tree.phases.length)) return false;
      if (monster.defId === 'goblin_king_t' && host.startThroneClock) {
        brain.throne = this.resumedThrones.get(monster) ?? createGoblinThrone(monster, now);
        this.resumedThrones.delete(monster);
      }
      this.battle.brains.set(monster, brain);
    }

    if (brain.pendingFormation) restoreFormation(brain, host);
    const tree = brain.tree;
    if (!tree) return false;
    if (tree.compiled && !tree.running) {
      return this.updateCompiledTree(monster, brain, tree, tree.compiled, host);
    }
    advanceBossTimeline(this.battle, monster, brain, host);
    if (monster.dead) return false;
    return this.updateTree(monster, brain, tree, host, host.target(), monster.bossPhase ?? 0);
  }

  /** 保存共同的亂數、預警及動作識別碼。 */
  captureTreeDirector(elapsedMs: number): BossDirectorSnapshot {
    return {
      version: 1, elapsedMs, rng: this.battle.rng.capture!().state, nextWarning: this.battle.nextWarning,
      nextHandle: this.nextHandle, groupReadyAt: [...this.groupReadyAt],
    };
  }

  /** 在恢復個別首領前接回已保存的亂數序列。 */
  restoreTreeDirector(saved: BossDirectorSnapshot): void {
    this.battle.rng = createMulberry32(saved.rng);
    this.battle.nextWarning = saved.nextWarning;
    this.nextHandle = saved.nextHandle;
    for (const [id, deadline] of saved.groupReadyAt) this.groupReadyAt.set(id, deadline);
  }

  /** 判斷該怪物是否已有需要隨場上實體保存的樹。 */
  hasTree(monster: RuntimeMonster): boolean {
    return this.battle.brains.get(monster)?.tree !== undefined;
  }

  /** 保存已啟用行為樹的首領。所有排程資料可經 JSON 往返。 */
  captureTree(monster: RuntimeMonster): BossTreeSnapshot | undefined {
    const brain = this.battle.brains.get(monster);
    const tree = brain?.tree;
    if (!brain || !tree) return undefined;
    const motion = brain.motion;
    const zones = brain.zones.flatMap(({ x, y, radius, id, pulledAt, totalMs, endsAt, pull, slow, style }) =>
      style === 'fire' || style === 'ink' || style === 'vortex' || style === 'rose_vortex' || style === 'mochi' ||
      style === 'poison' || style === 'web'
        ? [{ kind: 'circle' as const, style, x, y, radius, id, pulledAt, totalMs, endsAt, pull, slow }] : []);
    const venom = this.battle.venom?.source === monster && this.battle.venom.handle !== undefined
      ? { until: this.battle.venom.until, handle: this.battle.venom.handle } : undefined;
    return {
      version: 1, tree: tree.state.capture(), born: monster.bornAtSec * 1000,
      readyAt: [...brain.readyAt], globalReadyAt: brain.globalReadyAt, lockedUntil: brain.lockedUntil,
      animStart: Number.isFinite(brain.animStart) ? brain.animStart : null, phaseAt: tree.phaseAt,
      queue: tree.queue.map(captureBossTask),
      fade: brain.fade, bellLastTick: brain.bell?.lastTick,
      randomByHandle: tree.randomByHandle.size ? [...tree.randomByHandle].map(([id, rng]) => [id, rng.capture!().state]) : undefined,
      zones: zones.length ? zones : undefined,
      venom,
      flight: brain.flight, flightHandle: tree.flightHandle, motionHandle: tree.motionHandle,
      motion: motion && { from: motion.from, to: motion.to, start: motion.start, end: motion.end,
        kind: motion.kind, jumpHeight: motion.jumpHeight },
      burrow: brain.burrow, burrowHandle: tree.burrowHandle, guard: brain.guard, guardHitAt: brain.guardHitAt,
      festivalPeers: captureFestivalPeers(tree.festivalPeers),
      geffenTier3: tree.geffenTier3,
      formation: brain.formation ? { sourceId: brain.formation.source.id, until: brain.formation.until } : brain.pendingFormation,
      reactiveGuard: brain.reactiveGuard && { ...brain.reactiveGuard },
      trueDamageReadyAt: this.battle.trueDamageReadyAt.get(monster),
      // 只有併發投擲導致佇列順序無法表示來源時，才需擴充版本 1 的快照。
      bladeHandle: brain.blades && inferBladeHandle(tree, brain.blades) !== brain.bladeHandle ? brain.bladeHandle : undefined,
      blades: brain.blades?.map((blade) => ({ ...blade })),
      spears: tree.spearsByHandle?.size ? [...tree.spearsByHandle].map(([handle, blades]) => [handle, [...blades]]) : undefined,
      throneBusyUntil: brain.throneBusyUntil,
      traces: brain.traces?.size ? [...brain.traces.values()].map((trace) => ({ ...trace, areas: [...trace.areas] })) : undefined,
      inkVisionUntil: this.battle.inkVision?.source === monster ? this.battle.inkVision.until : undefined,
      elevation: motion?.kind === 'jump' ? brain.elevation : undefined,
    };
  }

  /** 還原目前版本的行為樹，並用已登記的命中重建預警。 */
  restoreTree(monster: RuntimeMonster, raw: unknown, elapsedMs: number, fieldStageId?: string, endless = false): void {
    const registered = registeredTree(monster.defId, fieldStageId);
    if (!registered || raw === undefined) return;
    const saved = bossTreeSnapshotSchema.parse(raw);
    const rng = this.battle.rng;
    // 建立固定長度的冷卻陣列時，使用臨時亂數流。還原不可消耗場次亂數。
    this.battle.rng = createMulberry32(0);
    let brain: Brain;
    try {
      brain = createBrain(this.battle, monster, elapsedMs, !endless || monster.tier !== MonsterTier.Mvp, endless, !endless,
        saved.geffenTier3 ?? false, fieldStageId);
    } finally {
      this.battle.rng = rng;
    }
    if (brain.readyAt.length !== saved.readyAt.length) throw new Error('首領快照的招式數不同。');
    const tree = brain.tree!;
    Object.assign(tree, {
      state: new BossTreeState(registered.tree, saved.tree), queue: saved.queue, phaseAt: saved.phaseAt, bellLastTick: saved.bellLastTick,
      running: saved.tree.states[0] === TreeStatus.Running, motionHandle: saved.motionHandle,
      flightHandle: saved.flightHandle, burrowHandle: saved.burrowHandle,
    });
    restoreLegacyBossTasks(monster.defId, tree.queue);
    validateContinuations(tree);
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
    if (saved.blades) brain.bladeHandle = saved.bladeHandle ?? inferBladeHandle(tree, saved.blades);
    if (saved.trueDamageReadyAt !== undefined) this.battle.trueDamageReadyAt.set(monster, saved.trueDamageReadyAt);
    for (const zone of saved.zones ?? []) brain.zones.push({ ...zone, slow: zone.slow });
    if (saved.venom) this.battle.venom = { source: monster, ...saved.venom };
    if (saved.traces) brain.traces = new Map(saved.traces.map((trace) => [trace.id, trace]));
    if (saved.inkVisionUntil !== undefined) this.battle.inkVision = { source: monster, until: saved.inkVisionUntil };
    for (const work of saved.queue) {
      if (work.type === 'impact') registerTreeWarning(brain, work, work.warningId, work.at);
    }
    brain.warnings.sort((a, b) => a.id - b.id);
    this.battle.brains.set(monster, brain);
  }

  /** 直接執行相容樹。先推進腳本，再檢查血量階段及一般招式。 */
  private updateCompiledTree(
    monster: RuntimeMonster, brain: Brain, tree: TreeBinding, selector: CompiledSelector, host: BossAttackHost,
  ): boolean {
    const now = host.nowMs;
    advanceBossTimeline(this.battle, monster, brain, host);
    if (monster.dead) return false;
    const scriptHolds = selector.script && this.runTreeScript(selector.script, monster, brain, host);
    if (monster.dead) return false;
    if (scriptHolds) return true;
    const phaseIndex = monster.bossPhase ?? 0;
    const phase = tree.phases[phaseIndex];
    if (phase && monster.hp <= phaseThreshold(monster, phase, host.bossPhaseRules) && !this.isHidden(monster, now)) {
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
      if ((attack.minPhase ?? 0) > phaseIndex) continue;
      if ((index < slots || (slots > 0 && attack.tier3)) && now >= brain.readyAt[index]! && distance <= attackRange(attack, host) &&
          (!attack.sharedCooldown || now >= (this.groupReadyAt.get(attack.sharedCooldown.id) ?? 0))) {
        this.readyTreeAttacks[count++] = slot;
      }
    }
    if (!count) return false;
    const leaf = selector.order[this.readyTreeAttacks[Math.floor(this.battle.rng() * count)]!]!;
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
    const effect = phase.effect;
    monster.bossPhase = phaseIndex + 1;
    if (host.bossPhaseRules && phase.required) monster.phaseGuardUntilMs = now + phase.required.guardMs;
    tree.phaseAt = now;
    brain.globalReadyAt = now + 3000;
    this.announceCast(monster, host, phase.nameKey);
    if (effect.kind === 'moonBell') {
      const rng = createMulberry32(Math.floor(this.battle.rng() * 0x80000000));
      brain.bell = startMoonBell(host.target() ?? target, rng, effect.durationMs, effect.sealed, host);
      emitBossImpact(host, { x: monster.x, y: monster.y }, 45, { fx: 'fx_smoke' });
      brain.lockedUntil = now + (effect.durationMs + MOON_BELL_RECOVERY_MS);
      advanceBossTimeline(this.battle, monster, brain, host);
      return true;
    }
    brain.lockedUntil = now + effect.lockMs;
    if (effect.kind === 'enrage') {
      monster.enraged = true;
      monster.damage = Math.round(monster.damage * effect.damage);
      monster.baseDamage = Math.round(monster.baseDamage * effect.damage);
      monster.speedMult *= effect.speed;
      brain.animStart = now;
      host.emit({ type: 'shake', durationMs: 300, magnitude: 6 });
      emitBossImpact(host, monster, monster.radius * 2.5, { fx: 'dust' });
    } else {
      this.executeTreeAtom(monster, brain, tree, host, target, this.nextHandle++, effect, phase.nameKey);
    }
    return effect.lockMs > 0;
  }

  /** 接受技能並保存招式及共用冷卻。原子完成時間獨立於施放鎖。 */
  private castTreeProgram(
    monster: RuntimeMonster, brain: Brain, tree: TreeBinding, program: BossProgram, attack: BossProgram,
    index: number, target: Point, host: BossAttackHost,
  ): boolean {
    this.cooldownTreeCast(monster, brain, host, attack, index, program);
    this.executeTreeAtom(monster, brain, tree, host, target, this.nextHandle++,
      timedBossProgram(program, bossAttackRate(monster, host.nowMs)), attack.nameKey);
    if (brain.throne) brain.throneBusyUntil = attack.throneBusyMs === undefined ? brain.lockedUntil : host.nowMs + attack.throneBusyMs;
    return brain.lockedUntil > host.nowMs;
  }

  /** 登記已接受招式的時間與呈現事件。 */
  private cooldownTreeCast(
    monster: RuntimeMonster, brain: Brain, host: BossAttackHost, attack: BossProgram, index: number, program: BossProgram,
  ): void {
    const now = host.nowMs;
    const frenzy = attack.root.type === 'Frenzy';
    brain.readyAt[index] = now + attack.cooldownMs / (frenzy ? 1 : host.cadence);
    if (frenzy) monster.frenzyReadyMs = brain.readyAt[index];
    monster.meleeImpactMs = undefined;
    if (attack.sharedCooldown) this.groupReadyAt.set(attack.sharedCooldown.id, now + attack.sharedCooldown.durationMs);
    this.startGlobalCooldown(monster, brain, host, monster.bossPhase ?? 0);
    this.announceCast(monster, host, attack.nameKey);
    brain.lockedUntil = now + program.lockMs / bossAttackRate(monster, now);
  }

  /** 推進已選用樹的首領。通常只有招式就緒時才需要走訪節點。 */
  private updateTree(
    monster: RuntimeMonster, brain: Brain, tree: TreeBinding, host: BossAttackHost, target: Point | undefined,
    phaseIndex: number,
  ): boolean {
    const now = host.nowMs;
    const hold = now < brain.lockedUntil ||
      Boolean(brain.formation && !brain.formation.source.dead && now < brain.formation.until);
    const canSelect = !hold && !!target && now >= brain.globalReadyAt && !monster.telegraph?.isArrow && !controlled(monster);
    if (!canSelect && !tree.phases[phaseIndex] && !tree.running && !brain.bell) return hold;
    const distance = target ? Math.hypot(target.x - monster.x, target.y - monster.y) : Infinity;
    /** 僅在行為樹執行期間借用本步戰況。 */
    const current = this.treeFrame ??= { monster, brain, tree, host, target, distance, phaseIndex, canSelect, hold };
    current.monster = monster;
    current.brain = brain;
    current.tree = tree;
    current.host = host;
    current.target = target;
    current.distance = distance;
    current.phaseIndex = phaseIndex;
    current.canSelect = canSelect;
    current.hold = hold;
    tree.running = tree.state.tick(this.treeHost) === TreeStatus.Running;
    return current.hold;
  }

  /** 共用既有共用冷卻公式，避免兩種控制器長期漂移。 */
  private startGlobalCooldown(monster: RuntimeMonster, brain: Brain, host: BossAttackHost, phaseIndex: number): void {
    let phaseHaste = 1;
    const phases = brain.tree?.phases ?? noPhases;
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
    const { monster, brain, tree, host, target, distance } = current;
    if (node.kind === 'AdvancePhase') {
      const next = tree.phases[current.phaseIndex];
      return !!target && !!next && monster.hp <= phaseThreshold(monster, next, host.bossPhaseRules) && !this.isHidden(monster, host.nowMs);
    }
    if (node.kind === 'Cast') {
      const i = tree.attackIndexes.get(node.attack) ?? -1;
      const attack = brain.attacks[i];
      const slots = brain.throne ? goblinThroneView(brain.throne).skillSlots : brain.attacks.length;
      return current.canSelect && !!attack && (attack.minPhase ?? 0) <= current.phaseIndex
        && (i < slots || (slots > 0 && attack.tier3 === true)) && host.nowMs >= brain.readyAt[i]! && distance <= attackRange(attack, host)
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
    const { monster, brain, tree, host, target } = current;
    const now = host.nowMs;
    if (node.kind === 'AdvancePhase') {
      const next = tree.phases[current.phaseIndex];
      if (next) current.hold = this.startTreePhase(monster, brain, tree, current.phaseIndex, next, host, target!);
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
    program?: BossProgram | { readonly root: BossProgramNode }, skillKey?: string, node?: BossTreeAction,
  ): void {
    const now = host.nowMs;
    // 每次施放都消耗一次場次亂數，固定流程也必須維持後續選招的抽取順序。
    const seed = Math.floor(this.battle.rng() * 0x80000000);
    if (program?.root.type === 'Timeline') {
      if (!('id' in program)) throw new Error('時間軸缺少招式識別碼。');
      startTimeline({ battle: this.battle, monster, brain, tree, host }, program.id, program.root.id, handle, target, skillKey);
      advanceBossTimeline(this.battle, monster, brain, host);
      return;
    }
    const rng = createMulberry32(seed);
    const aim = host.target() ?? target;
    const context = {
      handle, now, source: monster, target: aim, lockedTarget: target, rng, baseRadius: monster.def.radius,
      frenzy: (durationMs: number) => { monster.frenzyUntilMs = now + durationMs; },
      guard: (durationMs: number, reduction: number) => { brain.guard = { until: now + durationMs, reduction }; },
      goblinJump: (to: Point, windupMs: number, radius: number, multiplier: number) =>
        queueGoblinJump(this.battle, monster, brain, tree, host, handle, skillKey, now, to, windupMs, radius, multiplier),
      formKobolds: (heading: number) => queueKoboldFormation(this.battle, monster, brain, tree, host, handle, skillKey, heading),
      poseKobolds: () => poseKobolds(this.battle, host, aim, now),
      koboldCounter: (durationMs: number) => {
        brain.reactiveGuard = { until: now + durationMs, healTo: monster.hp, readyAt: now, handle, skillKey };
      },
      koboldLeader: (kind: 'rally' | 'duel' | 'banner') => {
        /** 將技能落點調整到可通行的位置。 */
        const safe = (point: Point) => walkableLanding(host.bounds, monster, point);
        if (kind === 'rally') this.geffen.startRally(monster, host, rng, safe);
        else if (kind === 'duel') this.geffen.startDuel(monster, aim, host, safe);
        else brain.lockedUntil = now + this.geffen.startBanner(monster, aim, host, safe);
        brain.animStart = now;
      },
      warnNow: (warning: Omit<Extract<BossAtomTask, { type: 'warn' }>, 'type' | 'at' | 'handle' | 'skillKey'>) =>
        warnTreeAtom(this.battle, brain, tree, host, { ...warning, at: now, handle, skillKey, type: 'warn' }),
      move: (to: Point, delayMs: number, durationMs: number, kind: 'jump' | 'dash') => {
        const start = now + delayMs;
        brain.motion = { from: { x: monster.x, y: monster.y }, to, start, end: start + durationMs, kind };
        tree.motionHandle = handle;
      },
      persist: (area: Extract<BattleBossArea, { kind: 'circle' }>, durationMs: number, spec: PersistentArea) =>
        enqueueTreeZone(this.battle, brain, tree, { at: now, handle, skillKey }, area, durationMs, spec),
      woodBurst: (point: Point, radius: number, audible: boolean) => festivalWoodBurst({
        areaEffect: (area, style) => host.emit({ type: 'boss_area_fx', area, style, terrainOverlay: true }),
        effect: (target, size, impact) => emitBossImpact(host, target, size, impact),
      }, point, radius, audible),
      holdPeer: () => {
        const peer = findFestivalPeer(monster, host.geffen?.enemies);
        if (peer) {
          const peers = tree.festivalPeers ??= new Map();
          peers.set(handle, peer);
        }
      },
      projectile: (
        from: Point, to: Point, radius: number, durationMs: number, height: number, style: 'mochi' | 'peach', spin: number,
      ) => host.emit(festivalProjectileEvent(monster.id, from, to, radius, durationMs, height, style, spin)),
      pose: (at: number) => { brain.animStart = at; },
      face: (point: Point) => facePoint(monster, point),
      /** 階段招式可覆寫數量。後續一般召喚仍讀取原規格。 */
      summon: (random: () => number = rng, minionId?: string, count?: number) => {
        brain.animStart = now;
        const spec = minionId === undefined ? tree.summon : MONSTER_SUMMON_SPECS.find((entry) =>
          entry.bossId === monster.defId && entry.minionId === minionId);
        if (spec) summonBossMinions(monster, host, count === undefined ? spec : { ...spec, count }, random);
      },
      announce: (key: string) => host.emit({ type: 'announce', key }),
      effect: (point: Point, radius: number, impact: Impact) => emitBossImpact(host, point, radius, impact),
      nextTrace: () => this.battle.nextWarning++,
      trace: (id: number, style: BattleBossTrace['style'], areas: readonly BattleBossTraceArea[]) =>
        setTreeTrace(brain, id, style, areas),
      walkable: (point: Point) => host.bounds.isWalkable?.(point.x, point.y) ?? true,
      safe: (point: Point) => walkableLanding(host.bounds, monster, point),
      woundStages: () => Math.max(0, Math.min(3, Math.floor((1 - monster.hp / monster.maxHp) * 4))),
      spawnEgg: (point: Point, defId: string, hpRatio: number) => {
        const egg = host.geffen?.spawnMinion(defId, walkableLanding(host.bounds, monster, point));
        if (egg) egg.maxHp = egg.hp = Math.max(1, Math.round(monster.maxHp * hpRatio));
        return egg;
      },
      groundDistance: (origin: Point, angle: number, length: number) => groundChargeDistance(host.bounds, origin, angle, length),
      lockFor: (durationMs: number) => { brain.lockedUntil = now + durationMs; },
      fieldStageId: host.fieldStageId,
      endless: host.endless,
      spawnEncounterObject: (defId: string, point: Point) =>
        host.geffen?.spawnMinion(defId, walkableLanding(host.bounds, monster, point))?.id,
      rememberRandom: () => tree.randomByHandle.set(handle, rng),
      enqueue: (task: BossAtomTask) => enqueueBossAtom(tree.queue, skillKey === undefined ? task : { ...task, skillKey }),
    };
    if (program) {
      const charge = host.huntVersion === 2 && 'huntCharge' in program && program.huntCharge;
      startBossProgram(charge || program.root, context);
    } else if (node?.kind === 'Atom') startBossProgram(node.atom, context);
    else if (node?.kind === 'Summon') context.summon();
    advanceBossTimeline(this.battle, monster, brain, host);
  }

  /** 不配置搜尋回呼，檢查是否仍有此葉節點的工作。 */
  private treeActionPending(tree: TreeBinding, handle: number): boolean {
    for (const task of tree.queue) if (task.handle === handle) return true;
    return false;
  }

  /** 撤銷指定葉節點尚未結算的工作及它持有的移動或隱身。 */
  private cancelTreeAction({ tree, brain, monster }: TreeFrame, handle: number): void {
    for (let i = tree.queue.length - 1; i >= 0; i--) {
      const task = tree.queue[i]!;
      if (task.handle !== handle) continue;
      if (task.type === 'impact') removeTreeWarning(brain, task.warningId);
      if (task.type === 'zoneEnd') removeTreeZone(brain, task.zoneId);
      cancelTraceTask(task, brain, this.battle, monster);
      tree.queue.splice(i, 1);
    }
    tree.randomByHandle.delete(handle);
    if (this.battle.venom?.handle === handle) this.battle.venom = undefined;
    tree.festivalPeers?.delete(handle);
    tree.spearsByHandle?.delete(handle);
    showBlades(brain, handle, undefined);
    if (brain.reactiveGuard?.handle === handle) brain.reactiveGuard = undefined;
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
        if (!tree) return;
        // 保留接受外圈箭雨時的場次亂數消耗。
        this.battle.rng();
        const handle = this.nextHandle++;
        for (const wave of waves) enqueueBossAtom(tree.queue,
          { type: 'goblin', at: host.nowMs + wave.delayMs, handle, job: { kind: 'volley', wave, fallback } });
        advanceBossTimeline(this.battle, monster, brain, host);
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

  /** 發出招式名稱與首領共用的施放音效。 */
  private announceCast(monster: RuntimeMonster, host: BossAttackHost, nameKey: string): void {
    host.emit({ type: 'boss_cast', monsterId: monster.id, nameKey });
    const sound = BOSS_CAST_SOUNDS.get(monster.defId);
    if (sound) host.emit({ type: 'sfx', sound, volume: 0.45, limit: 2 });
  }
}
