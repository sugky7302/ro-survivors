import { bossPath, type Point } from '../boss-runtime/cast';
import { CALLIGRAPHY } from '../boss-runtime/ink-script';
import type { BattleBossTraceArea, BattleEvent } from '../battle-state';
import { createMulberry32 } from '../deterministic-rng';

export const FESTIVAL_RARE_BOSS = 'dark_snake_lord';
export const FESTIVAL_RITUAL_MS = 6000;

const ARMED_AT = 1e9;
const CHANCE = 0.2;

export interface FestivalRare {
  readonly at: number;
  readonly position: Point | null;
  readonly spawned?: true;
}

/** 原作本機節慶於開局擲骰。點香必定排入稀有頭目。 */
export function festivalRareAtStart(seed: number, incense: boolean): FestivalRare | undefined {
  const rng = createMulberry32((seed ^ 0x10a7f421) >>> 0);
  return incense || rng() < CHANCE ? { at: ARMED_AT, position: null } : undefined;
}

export function restoreFestivalRare(value: unknown, alreadySpawned: boolean): FestivalRare | undefined {
  if (typeof value !== 'object' || !value || !('at' in value) || typeof value.at !== 'number' || !Number.isFinite(value.at)) {
    return undefined;
  }
  if (value.at >= ARMED_AT) return { at: ARMED_AT, position: null };
  if (!('position' in value)) return undefined;
  const position = value.position;
  if (!position || typeof position !== 'object' || !('x' in position) || !('y' in position)
    || typeof position.x !== 'number' || typeof position.y !== 'number'
    || !Number.isFinite(position.x) || !Number.isFinite(position.y)) return undefined;
  return {
    at: value.at, position: { x: position.x, y: position.y },
    ...(alreadySpawned || ('spawned' in value && value.spawned === true) ? { spawned: true } : {}),
  };
}

export function startFestivalRitual(position: Point, elapsedSec: number): FestivalRare {
  return { at: elapsedSec + FESTIVAL_RITUAL_MS / 1000, position };
}

export function festivalRitualEvents(event: FestivalRare, previousSec: number, nowSec: number): BattleEvent[] {
  if (!event.position || event.spawned) return [];
  const start = event.at - FESTIVAL_RITUAL_MS / 1000;
  const crossed = (at: number) => previousSec < at - 1e-8 && nowSec >= at - 1e-8;
  const out: BattleEvent[] = [];
  for (const c of [0.15, 0.5, 0.85]) {
    if (crossed(start + c * 6)) out.push({ type: 'shake', durationMs: 400, magnitude: 3 + c * 4 });
  }
  if (crossed(event.at - 0.05)) {
    out.push(
      { type: 'boss_area_fx', area: { kind: 'circle', ...event.position, radius: 299 }, style: 'ink_burst' },
      { type: 'shake', durationMs: 600, magnitude: 9 },
      { type: 'sfx', sound: 'ef_thunderstorm', volume: 0.55, limit: 2 },
      { type: 'announce', key: 'battle.announcement.theEvilSnakeLordHasAwakened' },
    );
  }
  return out;
}

const RING = bossPath(Array.from({ length: 49 }, (_, i) => {
  const angle = i / 48 * 2 * Math.PI;
  return { x: Math.cos(angle) * 230, y: Math.sin(angle) * 230 };
}));
const SYMBOLS = CALLIGRAPHY.map((points) => bossPath(points.map(([x, y]) => ({ x: x * 140, y: y * 140 }))));

/** 原作 tF。墨環先描畫，九筆符文再依序出現。 */
export function festivalRitualAreas(elapsedMs: number): readonly BattleBossTraceArea[] {
  const visible = (sketchMs: number, paintMs: number) => Math.max(0, Math.min(1, (elapsedMs - sketchMs) / paintMs));
  return [
    ...RING.segments(46, 0, RING.length * visible(300, 1500)),
    ...SYMBOLS.flatMap((path, i) => path.segments(34, 0, path.length * visible(1800 + i * 3400 / SYMBOLS.length, 240))),
  ];
}
