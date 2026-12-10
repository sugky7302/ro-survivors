import type { MonsterSummonSpec } from '@entities/monster';
import type { ExpandedStatusId } from '@entities/status-effect';

import type { BattleBossArea, BattleBossAreaFx, BattleBossBlade, BattleBossTrace, BattleBossTraceArea, BattleBossZone, BossWarningTint, MonsterGroundSprite } from '../battle-state';

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** 在指定位置播放既有畫面或音效素材。 */
export interface Impact {
  readonly fx?: string;
  readonly sprite?: { readonly id: string; readonly scale: number; readonly playbackRate: number };
  readonly groundSprite?: MonsterGroundSprite & { readonly id: string };
  readonly sound?: string;
  readonly volume?: number;
  readonly limit?: number;
  readonly shake?: { readonly durationMs: number; readonly magnitude: number };
}

export interface AreaImpact extends Impact {
  readonly areaFx?: BattleBossAreaFx;
  readonly tint?: BossWarningTint;
  readonly progressMs?: number;
}

export type BossDamage = number | { readonly maxHpFraction: number };

export interface PersistentArea {
  readonly style: BattleBossZone['style'];
  readonly slow?: number;
  readonly damage?: { readonly intervalMs: number; readonly multiplier: number; readonly delayMs?: number };
  readonly pull?: { readonly speed: number; readonly innerRadius: number };
}

export interface BossMinion extends Point {
  hp: number;
  maxHp: number;
  dead: boolean;
}

/** 把頭目招式與戰鬥場地相接，提供施放期間的座標、碰撞與效果操作。 */
export interface BossCast {
  readonly rng: () => number;
  origin(): Point;
  aim(): Point;
  liveAim(): Point | undefined;
  healthRatio(): number;
  maxHp(): number;
  healFraction(fraction: number): void;
  harmPlayer(multiplier: number): void;
  inkVision(durationMs: number): boolean;
  baseRadius(): number;
  groupPeer(): (() => Point) | undefined;
  face(point: Point): void;
  attack(): void;
  poseGroup(ids: ReadonlySet<string>): void;
  at(delayMs: number, action: () => void): void;
  warn(
    area: BattleBossArea, windupMs: number, damage: BossDamage,
    impact?: AreaImpact, onImpact?: () => void, shouldHit?: () => boolean, onHit?: () => void,
  ): { move(point: Point): void; cancel(): void };
  isWalkable(point: Point): boolean;
  /** 地面衝鋒在牆前可走的距離，供預警和位移共用。 */
  groundChargeDistance?(origin: Point, angle: number, length: number): number;
  /** 檢查衝鋒與目標間的牆面阻擋。 */
  clearLine?(origin: Point, target: Point): boolean;
  hit(area: BattleBossArea, damage: BossDamage): void;
  during(durationMs: number, action: (elapsedMs: number, dtMs: number) => void): void;
  travel(target: Point): void;
  flight(remainingMs: number, elevation: number, opacity: number): void;
  blades(slots: readonly BattleBossBlade[]): void;
  trace(style: BattleBossTrace['style']): (areas: readonly BattleBossTraceArea[]) => void;
  movePlayer(point: Point): void;
  slowPlayer(factor: number, durationMs: number): void;
  inflictPlayerStatus(statusId: ExpandedStatusId, chance: number): void;
  pushPlayer(angle: number, distance: number, durationMs: number): void;
  venom(multiplier: number, durationMs: number): void;
  spawnMinion(defId: string, point: Point): BossMinion | undefined;
  despawnMinion(monster: BossMinion): void;
  announce(key: string): void;
  reactiveGuard(durationMs: number, counter: () => void): void;
  formation(angle: number, length: number, width: number, gap: number, windupMs: number, damage: number): void;
  rally(): void;
  duel(): void;
  banner(): number;
  jumpLanding(target: Point): Point;
  move(from: Point, to: Point, delayMs: number, durationMs: number, kind: 'jump' | 'dash', jumpHeight?: number): void;
  fade(from: number, to: number, durationMs: number): void;
  blinkNearTarget(minRadius: number, maxRadius: number, attempts: number): Point;
  burrow(durationMs: number, sinkMs: number): void;
  surface(point: Point, sinkMs?: number): void;
  guard(durationMs: number, reduction: number): void;
  effect(point: Point, radius: number, impact: Impact): void;
  areaEffect(area: BattleBossArea, style: BattleBossAreaFx): void;
  persist(area: CircleArea, durationMs: number, spec: PersistentArea): void;
  bubble(from: Point, to: Point, radius: number, durationMs: number): void;
  festivalProjectile(
    from: Point, to: Point, radius: number, durationMs: number, height: number, style: 'peach' | 'mochi', spin: number,
  ): void;
  ember(target: Point, offset: Point, height: number, radius: number, style?: 'shaman'): void;
  summon(spec: MonsterSummonSpec): void;
  summonAt(defId: string, point: Point): void;
  moonBell(durationMs: number, sealed: boolean): number;
}

export type Factory = (cast: BossCast) => number;

/** 登錄一招頭目攻擊的距離、冷卻及可用場地。 */
export interface BossAttack {
  readonly nameKey: string;
  readonly cooldownMs: number;
  readonly range: number;
  readonly run: Factory;
  readonly summon?: boolean;
  readonly sharedCooldown?: { readonly id: string; readonly durationMs: number };
  readonly fieldOnly?: boolean;
  readonly fieldStageId?: string;
  readonly tier3?: boolean;
  /** 王座退場依原作 busyUntil 判定，部分招式另有較長的 castLockUntil。 */
  readonly throneBusyMs?: number;
}

export type CircleArea = Extract<BattleBossArea, { kind: 'circle' }>;

/** 原作 g1。火區每 500 ms 結算，第一跳在 650 ms。 */
export function firePatch(
  cast: BossCast, point: Point, radius: number, spec: { readonly durationMs: number; readonly multiplier: number },
): void {
  cast.persist({ kind: 'circle', ...point, radius }, spec.durationMs, {
    style: 'fire', damage: { intervalMs: 500, delayMs: 150, multiplier: spec.multiplier },
  });
}

/** 播放金色地面效果。前導命中另播放金幣音效與震動。 */
export function goldBurst(cast: Pick<BossCast, 'areaEffect' | 'effect'>, point: Point, radius: number, audible = true): void {
  cast.areaEffect({ kind: 'circle', ...point, radius }, 'gold');
  if (audible) {
    cast.effect(point, radius, {
      sound: 'ef_coin', volume: 0.4, limit: 4, shake: { durationMs: 200, magnitude: Math.min(6, 2 + radius / 50) },
    });
  }
}

export function jumpTo(
  cast: BossCast, target: Point, radius: number, windupMs: number, damage: number,
  impact?: AreaImpact, onImpact?: () => void,
): void {
  const landing = cast.jumpLanding(target);
  const flightMs = Math.min(420, windupMs * 0.45);
  cast.face(landing);
  cast.move(cast.origin(), landing, windupMs - flightMs, flightMs, 'jump');
  cast.warn({ kind: 'circle', ...landing, radius }, windupMs, damage, impact, () => {
    cast.attack();
    onImpact?.();
  });
}


/** 原作 WT。蓄力期間拉動玩家，結束時才在中心結算傷害。 */
export function vortex(
  pullRadius: number, speed: number, impactRadius: number, damage: number, impact: AreaImpact,
  style: 'vortex' | 'rose_vortex' = 'vortex',
): Factory {
  return (cast) => {
    const center = cast.origin();
    cast.attack();
    cast.persist({ kind: 'circle', ...center, radius: pullRadius }, 3200, {
      style, pull: { speed, innerRadius: 20 },
    });
    cast.warn({ kind: 'circle', ...center, radius: impactRadius }, 3200, damage, impact);
    return 3500;
  };
}

export interface BossPath {
  readonly length: number;
  distanceTo(point: Point, from?: number, to?: number): number;
  segments(width: number, from?: number, to?: number): readonly BattleBossTraceArea[];
}

/** 以沿折線的距離切出同一段碰撞範圍及預警。 */
export function bossPath(points: readonly Point[]): BossPath {
  let length = 0;
  const links = points.slice(0, -1).flatMap((start, index) => {
    const end = points[index + 1]!;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const size = Math.hypot(dx, dy);
    if (size === 0) return [];
    const begin = length;
    length += size;
    return [{ start, begin, size, dx: dx / size, dy: dy / size, angle: Math.atan2(dy, dx) }];
  });

  function slice(from: number, to: number) {
    return links.flatMap((link) => {
      const start = Math.max(from - link.begin, 0);
      const end = Math.min(to - link.begin, link.size);
      return end > start ? [{ link, start, end }] : [];
    });
  }

  return {
    length,
    distanceTo: (point, from = 0, to = length) => {
      let distance = Infinity;
      for (const { link, start, end } of slice(from, to)) {
        const { dx, dy } = link;
        const x = point.x - link.start.x;
        const y = point.y - link.start.y;
        const along = Math.max(start, Math.min(end, x * dx + y * dy));
        distance = Math.min(distance, Math.hypot(x - along * dx, y - along * dy));
      }
      return distance;
    },
    segments: (width, from = 0, to = length) => slice(from, to).map(({ link, start, end }) => ({
      kind: 'line',
      x: link.start.x + link.dx * start, y: link.start.y + link.dy * start,
      angle: link.angle, radius: end - start, width,
    })),
  };
}
