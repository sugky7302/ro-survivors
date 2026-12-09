import { planMonsterSplit, MonsterTier } from '@entities/monster';
import type { RunSnapshotV1 } from '@entities/run-session';
import type { ExpandedStatusId } from '@entities/status-effect';
import type { BattleBossArea, BattleBossAttackTelegraph, BattleBossBlade, BattleBossTrace, BattleBossZone, BattleEvent, BattleMapBounds, BattleMonsterState } from '../battle-state';
import { createMulberry32 } from '../deterministic-rng';
import { connectedWalkablePoints, groundChargeDistance, hasWalkableLine, nearestWalkablePoint, sweepGroundMotion } from '../nearest-walkable';
import { nonNegativeNumber, snapshotRecord } from '../pyramid-snapshot';
import { isShamanCaster, isTideElite, type RuntimeMonster } from '../wave-spawner';
import { BOSS_CAST_SOUNDS, bossAttackDefinitions, bossPhaseDefinitions, type BossAttack, type BossPhaseAttack } from './catalog';
import type { BossCast, BossDamage, Factory, Impact, PersistentArea, Point } from './cast';
import { isInsideBossArea } from './geometry';
import {
  advanceGoblinThrone, createGoblinThrone, goblinThroneView, restoreGoblinThrone, throneElevation, throneLandingArea,
  type GoblinThrone,
} from './goblin-throne';
import { GeffenEncounter, type GeffenCombatHost } from './geffen-encounter';
import {
  advanceMoonBell, captureMoonBell, MOON_BELL_RECOVERY_MS, moonBellView, restoreMoonBell, startMoonBell, type MoonBell,
} from './moon-bell';

interface BossAttackHost {
  readonly nowMs: number;
  readonly bounds: BattleMapBounds;
  readonly gcdMultiplier: number;
  readonly cadence: number;
  readonly allowSummons: boolean;
  readonly endless: boolean;
  readonly allowFieldOnlyAttacks?: boolean;
  readonly fieldStageId?: string;
  target(): Point | undefined;
  pullPlayer?(point: Point): void;
  hurt(damage: number, trueDamage?: boolean, source?: RuntimeMonster): void;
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

interface Brain {
  readonly attacks: readonly BossAttack[];
  readonly phases: readonly BossPhaseAttack[];
  readonly readyAt: number[];
  readonly pending: ScheduledAction[];
  readonly warnings: Warning[];
  readonly zones: Zone[];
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

/** 原作 $p：每隻頭目維護獨立的冷卻、施放鎖及尚未結算的招式。 */
export class BossAttackController {
  private brains = new WeakMap<RuntimeMonster, Brain>();
  private rng = createMulberry32(0);
  private nextWarning = 1;
  private seed = 0;
  private resumedThrones = new WeakMap<RuntimeMonster, GoblinThrone>();
  private geffen = new GeffenEncounter(sweepDash);
  private readonly groupReadyAt = new Map<string, number>();
  private trueDamageReadyAt = new WeakMap<RuntimeMonster, number>();
  private venom?: { readonly source: RuntimeMonster; until: number };
  private inkVision?: { readonly source: RuntimeMonster; readonly until: number };

  reset(seed: number): void {
    this.brains = new WeakMap();
    this.resumedThrones = new WeakMap();
    this.seed = seed;
    this.rng = createMulberry32(seed ^ 0xb055a77a);
    this.nextWarning = 1;
    this.geffen = new GeffenEncounter(sweepDash);
    this.groupReadyAt.clear();
    this.trueDamageReadyAt = new WeakMap();
    this.venom = undefined;
    this.inkVision = undefined;
  }

  cancel(monster: RuntimeMonster): void {
    this.brains.delete(monster);
    this.resumedThrones.delete(monster);
    this.geffen.cancel(monster);
    if (this.venom?.source === monster) this.venom = undefined;
    if (this.inkVision?.source === monster) this.inkVision = undefined;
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

  resumeThrone(monster: RuntimeMonster, saved: unknown): void {
    if (monster.defId !== 'goblin_king_t') return;
    const throne = restoreGoblinThrone(saved);
    if (throne) this.resumedThrones.set(monster, throne);
  }

  snapshotGeffen(monster: RuntimeMonster) {
    return this.geffen.snapshot(monster);
  }

  resumeGeffen(monster: RuntimeMonster, raw: unknown, now: number, spawn: GeffenCombatHost['spawnMinion']): void {
    this.geffen.resume(monster, raw, now, spawn);
  }

  reactToDamage(monster: RuntimeMonster, now: number): void {
    if (monster.tier === MonsterTier.Normal) return;
    const riposte = this.brains.get(monster)?.riposte;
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
    const guardMs = Math.max(0, (brain.guard?.until ?? 0) - now, (brain.riposte?.until ?? 0) - now,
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

    this.advance(monster, brain, host);
    if (monster.dead) return false;
    if (monster.defId === 'kobold_leader') this.geffen.advance(monster, host);
    if (brain.bell && !advanceMoonBell(brain.bell, monster, host)) brain.bell = undefined;
    if (monster.dead) return false;
    if (brain.throne && host.startThroneClock && this.updateThrone(monster, brain, brain.throne, host)) return true;
    if (monster.dead) return false;
    const target = host.target();
    const phaseIndex = monster.bossPhase ?? 0;
    const phase = brain.phases[phaseIndex];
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
    const phaseHaste = brain.phases.slice(0, phaseIndex).reduce((haste, entry) => entry.haste ?? haste, 1);
    const globalCooldownMs = isShamanCaster(monster) ? 4000 : monster.tier === MonsterTier.Mvp ? 2200 : 3000;
    brain.globalReadyAt = now + globalCooldownMs
      * host.gcdMultiplier * monster.bossBrainHaste * phaseHaste / host.cadence;
    return this.startCast(monster, brain, host, attack, target);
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
      volley: (run) => {
        this.cast(monster, brain, host, (cast) => { run(cast); return 0; }, host.target() ?? monster);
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

  private createBrain(
    monster: RuntimeMonster, now: number, allowSummons: boolean, endless: boolean, allowFieldOnlyAttacks: boolean, tier3 = false,
    fieldStageId?: string,
  ): Brain {
    const attacks = bossAttackDefinitions(monster.defId, tier3).filter((attack) =>
      (allowSummons || !attack.summon) && (allowFieldOnlyAttacks || !attack.fieldOnly)
      && (!attack.fieldStageId || attack.fieldStageId === fieldStageId));
    const born = Math.min(now, monster.bornAtSec * 1000);
    return {
      attacks,
      phases: bossPhaseDefinitions(monster.defId, endless),
      readyAt: attacks.map(() => born + this.rng() * 3000),
      pending: [], warnings: [], zones: [],
      globalReadyAt: born + 2500, lockedUntil: 0, animStart: -Infinity, elevation: 0,
    };
  }

  private startCast(
    monster: RuntimeMonster, brain: Brain, host: BossAttackHost, attack: BossPhaseAttack | BossAttack, target: Point,
  ): boolean {
    this.announceCast(monster, host, attack.nameKey);
    const lockMs = this.cast(monster, brain, host, attack.run, target);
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

  private advance(monster: RuntimeMonster, brain: Brain, host: BossAttackHost): void {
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
    monster: RuntimeMonster, brain: Brain, host: BossAttackHost, run: Factory, target: Point,
  ): number {
    const rng = createMulberry32(Math.floor(this.rng() * 0x80000000));
    let at = host.nowMs;
    // 延遲動作需要這一幀的玩家座標。位置、存活狀態與輸出由 host 查詢。
    /** 將命中特效轉成繪製事件，素材載入由畫面層處理。 */
    const effect = (point: Point, radius: number, impact: Impact) => {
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
    };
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
        if (damage > 0) host.hurt(monster.damage * damage);
      } else if (host.geffen && at >= (this.trueDamageReadyAt.get(monster) ?? 0)) {
        this.trueDamageReadyAt.set(monster, at + 3000);
        host.hurt(host.geffen.maxPlayerHp * damage.maxHpFraction, true);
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
      harmPlayer: (multiplier) => { if (host.target()) host.hurt(monster.damage * multiplier); },
      inkVision: (durationMs) => {
        if (durationMs === 0) {
          if (this.inkVision?.source === monster) this.inkVision = undefined;
          return false;
        }
        if (this.inkVision && at < this.inkVision.until) return false;
        this.inkVision = { source: monster, until: at + durationMs };
        return true;
      },
      baseRadius: () => monster.def.radius,
      groupPeer: () => {
        const group = monster.def.group;
        if (!group) return undefined;
        const peer = host.geffen?.enemies.find((ally) =>
          ally !== monster && !ally.dead && ally.tier !== MonsterTier.Normal && ally.def.group === group);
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
          host.hurt(monster.damage * multiplier);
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
            if (!member.dead) host.hurt(member.damage * damage, false, member);
          });
        });
      },
      move: (from, to, delayMs, durationMs, kind, jumpHeight) => {
        brain.motion = { from, to, start: at + delayMs, end: at + delayMs + durationMs, kind, jumpHeight };
      },
      fade: (from, to, durationMs) => { brain.fade = { start: at, durationMs, from, to }; },
      blinkNearTarget: (minRadius, maxRadius, attempts) => {
        const aim = host.target() ?? target;
        const { isWalkable, width, height } = host.bounds;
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
      festivalProjectile: (from, to, radius, durationMs, height, style, spin) => host.emit({
        type: 'boss_festival_projectile', monsterId: monster.id,
        ...from, targetX: to.x, targetY: to.y, radius, durationMs, height, style, spin,
      }),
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
      summon: (spec) => {
        const spawns = planMonsterSplit({
          spec,
          originX: monster.x,
          originY: monster.y,
          // createRuntimeMonster 已依戰鬥時間加成 HP。
          waveTimeSec: 0,
          mobHpMult: 1,
          rng,
          clampWalkable: (x, y) => {
            const next = clampToMap(host.bounds, { x, y });
            const { isWalkable, width, height } = host.bounds;
            const point = isWalkable ? nearestWalkablePoint(isWalkable, width, height, next.x, next.y) : next;
            return [point.x, point.y];
          },
        });
        for (const spawn of spawns) {
          summonAt(spawn.defId, spawn);
        }
      },
    };
    return run(cast);
  }
}
