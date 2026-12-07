import { planMonsterSplit } from '@entities/monster';
import type { RunSnapshotV1 } from '@entities/run-session';
import type { BattleBossArea, BattleBossZone, BattleEvent, BattleMapBounds, BattleMonsterState } from '../battle-state';
import { createMulberry32 } from '../deterministic-rng';
import { connectedWalkablePoints, NEAREST_WALKABLE_CELL, nearestWalkablePoint } from '../nearest-walkable';
import type { RuntimeMonster } from '../wave-spawner';
import {
  BOSS_CAST_SOUNDS, bossAttackDefinitions, bossPhaseDefinitions, type BossAttack, type BossCast, type BossPhaseAttack,
  type Impact, type PersistentArea, type Point,
} from './catalog';
import { isInsideBossArea } from './geometry';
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
  target(): Point | undefined;
  pullPlayer?(point: Point): void;
  hurt(damage: number, trueDamage?: boolean): void;
  spawnBellGuardian(point: Point): RuntimeMonster | undefined;
  emit(event: BattleEvent): void;
  spawn(defId: string, x: number, y: number): boolean;
}

type Warning = BattleBossArea & {
  readonly id: number;
  readonly endsAt: number;
  readonly totalMs: number;
  readonly fx: string;
};
type BossView = Pick<BattleMonsterState, 'bossTelegraphs' | 'bossZones' | 'bossBurrowed' | 'bossOpacity'
  | 'bossGuardMs' | 'bossGuardHitMs' | 'bossElevation' | 'bossAttackAnimMs' | 'moonBell'>;
type Zone = Omit<BattleBossZone, 'remainingMs'> & {
  readonly endsAt: number;
  readonly pull?: PersistentArea['pull'];
  pulledAt: number;
};
type ScheduledAction = { readonly at: number; readonly run: () => void };
type Motion = {
  readonly from: Point;
  readonly to: Point;
  readonly start: number;
  readonly end: number;
  readonly kind: 'jump' | 'dash';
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
  guard?: { readonly until: number; readonly reduction: number; lastHit: number };
  elevation: number;
  bell?: MoonBell;
}

function clampToMap(bounds: BattleMapBounds, point: Point): Point {
  return {
    x: Math.max(24, Math.min(bounds.width - 24, point.x)),
    y: Math.max(24, Math.min(bounds.height - 24, point.y)),
  };
}

/** 衝鋒依行走格尺寸細分，逐段解析碰撞與沿牆滑動。 */
function sweepDash(bounds: BattleMapBounds, from: Point, to: Point): Point {
  if (!bounds.isWalkable) return to;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (NEAREST_WALKABLE_CELL / 4)));
  let { x, y } = from;
  for (let i = 0; i < steps; i++) {
    const nextX = x + dx / steps;
    const nextY = y + dy / steps;
    if (bounds.isWalkable(nextX, nextY)) {
      x = nextX;
      y = nextY;
    } else if (dx !== 0 && bounds.isWalkable(nextX, y)) {
      x = nextX;
    } else if (dy !== 0 && bounds.isWalkable(x, nextY)) {
      y = nextY;
    } else {
      break;
    }
  }
  return { x, y };
}

function controlled(monster: RuntimeMonster): boolean {
  const { stunMs, freezeMs, petrifyMs } = monster.statuses;
  return stunMs > 0 || freezeMs > 0 || petrifyMs > 0;
}

function advanceMotion(monster: RuntimeMonster, brain: Brain, bounds: BattleMapBounds, now: number): void {
  const motion = brain.motion;
  if (!motion || now < motion.start) return;
  const progress = Math.min(1, (now - motion.start) / (motion.end - motion.start));
  const next = clampToMap(bounds, {
    x: motion.from.x + (motion.to.x - motion.from.x) * progress,
    y: motion.from.y + (motion.to.y - motion.from.y) * progress,
  });
  // 原作跳躍可越過地形，施放時先鎖定可落地位置。
  const point = motion.kind === 'jump' ? next : sweepDash(bounds, monster, next);
  monster.x = point.x;
  monster.y = point.y;
  brain.elevation = motion.kind === 'jump' && progress < 1 ? Math.sin(Math.PI * progress) * 110 : 0;
  if (progress === 1) brain.motion = undefined;
}

/** 原作 $p：每隻頭目維護獨立的冷卻、施放鎖及尚未結算的招式。 */
export class BossAttackController {
  private brains = new WeakMap<RuntimeMonster, Brain>();
  private rng = createMulberry32(0);
  private nextWarning = 1;

  reset(seed: number): void {
    this.brains = new WeakMap();
    this.rng = createMulberry32(seed ^ 0xb055a77a);
    this.nextWarning = 1;
  }

  cancel(monster: RuntimeMonster): void {
    this.brains.delete(monster);
  }

  isHidden(monster: RuntimeMonster, now: number): boolean {
    const brain = this.brains.get(monster);
    return (brain?.burrow?.until ?? 0) > now || Boolean(brain?.bell && !brain.bell.tolled);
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

  guardReduction(monster: RuntimeMonster, now: number): number {
    const guard = this.brains.get(monster)?.guard;
    return guard && guard.until > now ? guard.reduction : 0;
  }

  markGuardHit(monster: RuntimeMonster, now: number): void {
    const guard = this.brains.get(monster)?.guard;
    if (guard && guard.until > now) guard.lastHit = now;
  }

  view(monster: RuntimeMonster, now: number): BossView | undefined {
    const brain = this.brains.get(monster);
    if (monster.dead || !brain) return undefined;
    const animMs = now - brain.animStart;
    const burrow = brain.burrow;
    const sunk = burrow ? Math.min(1, (now - burrow.start) / burrow.sinkMs) : 0;
    const fade = brain.fade;
    const opacity = fade ? fade.from + (fade.to - fade.from) * Math.min(1, (now - fade.start) / fade.durationMs) : 1;
    const guardMs = Math.max(0, (brain.guard?.until ?? 0) - now);
    const bell = brain.bell;
    const bellOpacity = !bell ? 1 : bell.tolled
      ? Math.min(1, (now - bell.endsAt) / 300)
      : Math.max(0, 1 - (now - bell.startsAt) / 300);
    return {
      moonBell: bell && moonBellView(bell, now),
      bossTelegraphs: brain.warnings.map(({ endsAt, ...warning }) => ({
        ...warning,
        remainingMs: Math.max(0, endsAt - now),
      })),
      bossZones: brain.zones.map(({ endsAt, pull, pulledAt, ...zone }) => ({ ...zone, remainingMs: Math.max(0, endsAt - now) })),
      bossBurrowed: Boolean(burrow && burrow.until > now),
      bossOpacity: Math.min(opacity * (1 - sunk), bellOpacity),
      bossElevation: brain.elevation - sunk * 34,
      bossGuardMs: guardMs,
      bossGuardHitMs: guardMs > 0 && brain.guard ? Math.max(0, 220 - (now - brain.guard.lastHit)) : 0,
      bossAttackAnimMs: animMs < 500 ? animMs : undefined,
    };
  }

  /** 回傳是否暫停通用移動與攻擊。 */
  update(monster: RuntimeMonster, host: BossAttackHost): boolean {
    if (monster.dead) {
      this.cancel(monster);
      return false;
    }
    if (monster.tier === 'normal') return false;
    const now = host.nowMs;
    let brain = this.brains.get(monster);
    if (!brain) {
      brain = this.createBrain(monster, now, host.allowSummons, host.endless, host.allowFieldOnlyAttacks !== false);
      if (!brain.attacks.length && !brain.phases.length) return false;
      this.brains.set(monster, brain);
    }

    this.advance(monster, brain, host);
    if (monster.dead) return false;
    if (brain.bell && !advanceMoonBell(brain.bell, monster, host)) brain.bell = undefined;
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
    if (now < brain.lockedUntil) return true;
    if (!target || controlled(monster) || monster.telegraph?.isArrow || now < brain.globalReadyAt) return false;
    const distance = Math.hypot(target.x - monster.x, target.y - monster.y);
    const ready = brain.attacks.flatMap((attack, i) => (
      now >= brain.readyAt[i]! && distance <= attack.range ? [i] : []
    ));
    if (!ready.length) return false;
    const index = ready[Math.floor(this.rng() * ready.length)]!;
    const attack = brain.attacks[index]!;
    brain.readyAt[index] = now + attack.cooldownMs / host.cadence;
    const phaseHaste = brain.phases.slice(0, phaseIndex).reduce((haste, entry) => entry.haste ?? haste, 1);
    brain.globalReadyAt = now + (monster.tier === 'mvp' ? 2200 : 3000)
      * host.gcdMultiplier * monster.bossBrainHaste * phaseHaste / host.cadence;
    return this.startCast(monster, brain, host, attack, target);
  }

  private createBrain(
    monster: RuntimeMonster, now: number, allowSummons: boolean, endless: boolean, allowFieldOnlyAttacks: boolean,
  ): Brain {
    const attacks = bossAttackDefinitions(monster.defId).filter((attack) =>
      (allowSummons || !attack.summon) && (allowFieldOnlyAttacks || !attack.fieldOnly));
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
    host.emit({ type: 'boss_cast', monsterId: monster.id, nameKey: attack.nameKey });
    const sound = BOSS_CAST_SOUNDS.get(monster.defId);
    if (sound) host.emit({ type: 'sfx', sound, volume: 0.45, limit: 2 });
    const lockMs = this.cast(monster, brain, host, attack, target);
    brain.lockedUntil = host.nowMs + lockMs;
    this.advance(monster, brain, host);
    return lockMs > 0;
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

  private cast(
    monster: RuntimeMonster, brain: Brain, host: BossAttackHost, attack: BossPhaseAttack | BossAttack, target: Point,
  ): number {
    const rng = createMulberry32(Math.floor(this.rng() * 0x80000000));
    let at = host.nowMs;
    // 延遲動作需要這一幀的玩家座標。位置、存活狀態與輸出由 host 查詢。
    const effect = (point: Point, radius: number, impact: Impact) => {
      if (impact.fx) {
        host.emit({ type: 'fx', ...point, radius, fx: impact.fx, strKey: impact.fx, durationMs: 400 });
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
    const hitArea = (area: BattleBossArea, multiplier: number, shouldHit?: () => boolean) => {
      const player = host.target();
      if (player && isInsideBossArea(area, player.x, player.y) && (!shouldHit || shouldHit())) {
        host.hurt(monster.damage * multiplier);
      }
    };
    const areaEffect: BossCast['areaEffect'] = (area, style) => host.emit({ type: 'boss_area_fx', area, style });
    const cast: BossCast = {
      rng,
      origin: () => ({ x: monster.x, y: monster.y }),
      aim: () => host.target() ?? target,
      face: (point) => {
        if (point.x !== monster.x) monster.facingX = point.x > monster.x ? 1 : -1;
      },
      attack: () => { brain.animStart = at; },
      at: schedule,
      warn: (area, windupMs, multiplier, impact, onImpact, shouldHit) => {
        const id = this.nextWarning++;
        brain.warnings.push({ ...area, id, endsAt: at + windupMs, totalMs: windupMs, fx: impact?.fx ?? '' });
        schedule(windupMs, () => {
          const index = brain.warnings.findIndex((warning) => warning.id === id);
          brain.warnings.splice(index, 1);
          if (onImpact) onImpact();
          if (impact?.areaFx) areaEffect(area, impact.areaFx);
          if (impact) effect(area, area.radius, impact);
          hitArea(area, multiplier, shouldHit);
        });
      },
      isWalkable: (point) => host.bounds.isWalkable?.(point.x, point.y) ?? true,
      jumpLanding: (target) => {
        const point = clampToMap(host.bounds, target);
        const { isWalkable, width, height } = host.bounds;
        if (!isWalkable || isWalkable(point.x, point.y)) return point;
        const nearest = clampToMap(host.bounds, nearestWalkablePoint(isWalkable, width, height, point.x, point.y));
        return isWalkable(nearest.x, nearest.y) ? nearest : { x: monster.x, y: monster.y };
      },
      move: (from, to, delayMs, durationMs, kind) => {
        brain.motion = { from, to, start: at + delayMs, end: at + delayMs + durationMs, kind };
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
        brain.guard = durationMs > 0 ? { until: at + durationMs, reduction, lastHit: -Infinity } : undefined;
      },
      effect,
      areaEffect,
      persist: (area, durationMs, spec) => {
        const id = this.nextWarning++;
        brain.zones.push({
          ...area, id, style: spec.style, pull: spec.pull, pulledAt: at, totalMs: durationMs, endsAt: at + durationMs,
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
      ember: (target, offset, height, radius) => host.emit({
        type: 'boss_ember', monsterId: monster.id, x: target.x + offset.x, y: target.y + offset.y,
        targetX: target.x, targetY: target.y, height, radius, durationMs: 520,
      }),
      moonBell: (durationMs, sealed) => {
        brain.bell = startMoonBell(cast.aim(), rng, durationMs, sealed, host);
        effect(cast.origin(), 45, { fx: 'fx_smoke' });
        return durationMs + MOON_BELL_RECOVERY_MS;
      },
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
          if (host.spawn(spawn.defId, spawn.x, spawn.y)) {
            host.emit({ type: 'fx', x: spawn.x, y: spawn.y, radius: 22, fx: 'fx_smoke', strKey: 'fx_smoke' });
          }
        }
      },
    };
    return attack.run(cast);
  }
}
