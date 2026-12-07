import type { MonsterSummonSpec } from '@entities/monster';

import type { BattleBossArea, BattleBossAreaFx, BattleBossBlade, BattleBossTrace, BattleBossTraceArea, BattleBossZone, BossWarningTint } from '../battle-state';

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Impact {
  readonly fx?: string;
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

export interface BossCast {
  readonly rng: () => number;
  origin(): Point;
  aim(): Point;
  liveAim(): Point | undefined;
  healthRatio(): number;
  maxHp(): number;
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
  hit(area: BattleBossArea, damage: BossDamage): void;
  during(durationMs: number, action: (elapsedMs: number, dtMs: number) => void): void;
  travel(target: Point): void;
  flight(remainingMs: number, elevation: number, opacity: number): void;
  blades(slots: readonly BattleBossBlade[]): void;
  trace(style: BattleBossTrace['style']): (areas: readonly BattleBossTraceArea[]) => void;
  movePlayer(point: Point): void;
  slowPlayer(factor: number, durationMs: number): void;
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
  ember(target: Point, offset: Point, height: number, radius: number): void;
  summon(spec: MonsterSummonSpec): void;
  moonBell(durationMs: number, sealed: boolean): number;
}

export type Factory = (cast: BossCast) => number;
export type CircleArea = Extract<BattleBossArea, { kind: 'circle' }>;

/** 原作 g1。火區每 500 ms 結算，第一跳在 650 ms。 */
export function firePatch(
  cast: BossCast, point: Point, radius: number, spec: { readonly durationMs: number; readonly multiplier: number },
): void {
  cast.persist({ kind: 'circle', ...point, radius }, spec.durationMs, {
    style: 'fire', damage: { intervalMs: 500, delayMs: 150, multiplier: spec.multiplier },
  });
}

export function goldBurst(cast: BossCast, point: Point, radius: number, audible = true): void {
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
