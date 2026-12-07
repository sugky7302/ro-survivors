import type { MonsterSummonSpec } from '@entities/monster';

import type { BattleBossArea, BattleBossAreaFx, BattleBossBlade, BattleBossZone, BossWarningTint } from '../battle-state';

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
  healthRatio(): number;
  maxHp(): number;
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
  move(from: Point, to: Point, delayMs: number, durationMs: number, kind: 'jump' | 'dash'): void;
  fade(from: number, to: number, durationMs: number): void;
  blinkNearTarget(minRadius: number, maxRadius: number, attempts: number): Point;
  burrow(durationMs: number, sinkMs: number): void;
  surface(point: Point, sinkMs?: number): void;
  guard(durationMs: number, reduction: number): void;
  effect(point: Point, radius: number, impact: Impact): void;
  areaEffect(area: BattleBossArea, style: BattleBossAreaFx): void;
  persist(area: CircleArea, durationMs: number, spec: PersistentArea): void;
  bubble(from: Point, to: Point, radius: number, durationMs: number): void;
  ember(target: Point, offset: Point, height: number, radius: number): void;
  summon(spec: MonsterSummonSpec): void;
  moonBell(durationMs: number, sealed: boolean): number;
}

export type Factory = (cast: BossCast) => number;
export type CircleArea = Extract<BattleBossArea, { kind: 'circle' }>;
