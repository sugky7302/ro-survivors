import type { BattleBossArea, BattleGoblinThrone } from '../battle-state';
import { createMulberry32 } from '../deterministic-rng';
import type { BossCast, Point } from './cast';

export const THRONE_CENTER: Point = { x: 2560, y: 2560 };
export const THRONE_RADIUS = 768;
export const THRONE_FINAL_AT_MS = 539_750;
export const THRONE_PERCH: Point = { x: 2560, y: 1728 };
const ARROW_PADDING = 192;
const JUMP_LOCK = 1600;
const JUMP_WINDUP = 1300;
const JUMP_FLIGHT = 420;
const ROUNDS = [
  { start: 180_000, duration: 60_000, hp: 0.75, slots: 6 },
  { start: 360_000, duration: 60_000, hp: 0.5, slots: 7 },
  { start: THRONE_FINAL_AT_MS, duration: 0, hp: 0, slots: 9 },
] as const;

interface ThroneMonster {
  x: number;
  y: number;
  hp: number;
  readonly maxHp: number;
}

interface Transition {
  readonly start: number;
  readonly from: Point;
  readonly to: Point;
  readonly damage: number;
}

export interface GoblinThrone {
  mode: BattleGoblinThrone['mode'];
  round: number;
  volley: number;
  nextVolleyAt: number;
  fightUntil: number;
  lateBy: number;
  transition?: Transition;
}

interface ThroneHost {
  readonly nowMs: number;
  readonly busyUntil: number;
  readonly seed: number;
  aim(): Point | undefined;
  announce(nameKey: string): void;
  startMvpClock(): void;
  volley(run: (cast: BossCast) => void): void;
  impact(center: Point, damage: number): void;
  safe(point: Point): Point;
}

function point(x: number, y: number): Point {
  return { x, y };
}

function vector(from: Point, angle: number, distance: number): Point {
  return point(from.x + Math.cos(angle) * distance, from.y + Math.sin(angle) * distance);
}

function squareClamp(position: Point, margin: number): Point {
  const r = THRONE_RADIUS - margin;
  return point(
    Math.max(THRONE_CENTER.x - r, Math.min(THRONE_CENTER.x + r, position.x)),
    Math.max(THRONE_CENTER.y - r, Math.min(THRONE_CENTER.y + r, position.y)),
  );
}

function rayBox(origin: Point, angle: number, maxLength: number, half: number): { from: number; to: number } | undefined {
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  let from = 0;
  let to = maxLength;
  for (const [component, remaining] of [
    [-ux, origin.x - (THRONE_CENTER.x - half)], [ux, THRONE_CENTER.x + half - origin.x],
    [-uy, origin.y - (THRONE_CENTER.y - half)], [uy, THRONE_CENTER.y + half - origin.y],
  ]) {
    if (Math.abs(component) < 1e-9) {
      if (remaining < 0) return;
    } else if (component < 0) {
      from = Math.max(from, remaining / component);
    } else {
      to = Math.min(to, remaining / component);
    }
  }
  return from <= to ? { from, to } : undefined;
}

/** 原作 Q2。量測射線到王座邊界的距離。 */
export function throneEdgeDistance(origin: Point, angle: number): number {
  return rayBox(origin, angle, Infinity, THRONE_RADIUS)?.to ?? 0;
}

export function createGoblinThrone(monster: ThroneMonster, now: number): GoblinThrone {
  let round = 0;
  while (round < ROUNDS.length - 1) {
    const phase = ROUNDS[round];
    if (now < phase.start || (now < phase.start + phase.duration && monster.hp > monster.maxHp * phase.hp)) break;
    round++;
  }
  return { mode: 'perch', round, volley: 0, nextVolleyAt: now + 6000, fightUntil: 0, lateBy: 0 };
}

export function goblinThroneView(state: GoblinThrone): BattleGoblinThrone {
  return {
    mode: state.mode,
    round: state.round,
    skillSlots: state.mode === 'fight' || state.mode === 'landing' ? ROUNDS[state.round - 1].slots : 0,
  };
}

export function throneLandingArea(state: GoblinThrone, now: number): { area: BattleBossArea; remainingMs: number } | undefined {
  const transition = state.transition;
  if (!transition || now >= transition.start + JUMP_WINDUP) return;
  return { area: { kind: 'circle', ...transition.to, radius: 140 }, remainingMs: transition.start + JUMP_WINDUP - now };
}

export function throneElevation(state: GoblinThrone, now: number): number {
  if (!state.transition) return 0;
  const elapsed = now - state.transition.start;
  const ratio = Math.max(0, Math.min(1, (elapsed - JUMP_WINDUP + JUMP_FLIGHT) / JUMP_FLIGHT));
  return ratio < 1 ? Math.sin(Math.PI * ratio) * 110 : 0;
}

/** 原作 YF 與 Tl。王座時鐘獨立於一般選招冷卻。 */
export function advanceGoblinThrone(state: GoblinThrone, monster: ThroneMonster, host: ThroneHost): boolean {
  const { nowMs } = host;
  if (state.transition) {
    const { start, from, to, damage } = state.transition;
    const elapsed = nowMs - start;
    const ratio = Math.max(0, Math.min(1, (elapsed - JUMP_WINDUP + JUMP_FLIGHT) / JUMP_FLIGHT));
    Object.assign(monster, point(from.x + (to.x - from.x) * ratio, from.y + (to.y - from.y) * ratio));
    if (elapsed >= JUMP_WINDUP && damage >= 0) {
      state.transition = { start, from, to, damage: -1 };
      host.impact(to, damage);
    }
    if (elapsed < JUMP_LOCK) return true;
    state.transition = undefined;
    if (state.mode === 'retreat') {
      state.mode = 'perch';
      state.nextVolleyAt = nowMs + 3000;
    } else {
      state.mode = 'fight';
      state.fightUntil = nowMs + ROUNDS[state.round - 1].duration - state.lateBy;
    }
  }

  if (state.mode === 'fight') {
    const phase = ROUNDS[state.round - 1];
    if (phase.duration === 0 || nowMs < host.busyUntil
      || (monster.hp > monster.maxHp * phase.hp && nowMs < state.fightUntil)) return false;
    host.announce('battle.announcement.archersFire');
    state.mode = 'retreat';
    state.transition = { start: nowMs, from: point(monster.x, monster.y), to: THRONE_PERCH, damage: 0 };
    return true;
  }

  Object.assign(monster, THRONE_PERCH);
  if (nowMs >= state.nextVolleyAt) {
    state.nextVolleyAt = nowMs + 7000;
    const index = state.volley++;
    const rng = createMulberry32(host.seed ^ 7331 ^ Math.imul(index + 1, 0x9e3779b9));
    host.volley((cast) => archerVolley(cast, index, rng));
  }
  const next = ROUNDS[state.round];
  const aim = host.aim();
  if (next && aim && nowMs >= next.start) {
    state.round++;
    const lateBy = nowMs - next.start;
    state.lateBy = lateBy > 1000 ? lateBy : 0;
    state.mode = 'landing';
    if (state.round === ROUNDS.length) host.startMvpClock();
    host.announce(state.round === ROUNDS.length ? 'battle.announcement.playtimeIsOver' : 'battle.announcement.nowItSMyTurn');
    const distance = Math.min(THRONE_RADIUS - 160, Math.hypot(aim.x - THRONE_CENTER.x, aim.y - THRONE_CENTER.y));
    const angle = Math.atan2(aim.y - THRONE_CENTER.y, aim.x - THRONE_CENTER.x);
    const to = host.safe(vector(THRONE_CENTER, angle, distance));
    state.transition = { start: nowMs, from: THRONE_PERCH, to, damage: 2.4 };
  }
  return true;
}

function volleyLine(cast: BossCast, origin: Point, angle: number, length: number, width: number): void {
  const clip = rayBox(origin, angle, length, THRONE_RADIUS + ARROW_PADDING);
  if (!clip || clip.to - clip.from < width) return;
  const start = vector(origin, angle, clip.from);
  const attack = { kind: 'line', ...start, angle, radius: clip.to - clip.from, width } as const;
  cast.warn(attack, 1700, 1.4, { areaFx: 'arrows' });
}

/** 原作 zF。外圈據點輪替四種箭雨，與頭目現身的攻擊窗分開。 */
function archerVolley(cast: BossCast, index: number, rng: () => number): void {
  const angle = rng() * Math.PI * 2;
  const length = THRONE_RADIUS * 3 + 400;
  switch (index % 4) {
    case 0: {
      const reach = THRONE_RADIUS * 1.42 + 80;
      for (const start of [0, 150]) cast.at(start ? 1600 : 0, () => {
        const extent = THRONE_RADIUS * (Math.abs(Math.sin(angle)) + Math.abs(Math.cos(angle))) + 65;
        const from = vector(THRONE_CENTER, angle, -reach);
        for (let step = -reach + start; step <= reach; step += 300) {
          if (Math.abs(step) <= extent) volleyLine(cast, vector(from, angle + Math.PI / 2, step), angle, reach * 2, 130);
        }
      });
      break;
    }
    case 1:
      for (let round = 0; round < 2; round++) cast.at(round * 1300, () => {
        const facing = angle + round * Math.PI / 2;
        const start = vector(cast.aim(), facing, -THRONE_RADIUS - 200);
        for (const step of [-260, 0, 260]) volleyLine(cast, vector(start, facing + Math.PI / 2, step), facing, length + 400, 120);
      });
      break;
    case 2:
      for (let round = 0; round < 2; round++) cast.at(round * 1600, () => {
        const facing = angle + round * Math.PI;
        const reach = (THRONE_RADIUS + 40) / Math.max(Math.abs(Math.sin(facing)), Math.abs(Math.cos(facing)));
        const from = vector(THRONE_CENTER, facing, reach);
        for (let fan = -2; fan <= 2; fan++) volleyLine(cast, from, facing + Math.PI + fan * 0.22, length, 110);
      });
      break;
    default:
      for (let shot = 0; shot < 6; shot++) cast.at(shot * 600, () => {
        const facing = rng() * Math.PI * 2;
        const distance = shot ? 60 + rng() * 220 : 0;
        const center = squareClamp(vector(cast.aim(), facing, distance), 85);
        cast.warn({ kind: 'circle', ...center, radius: 85 }, 1500, 1.4, { areaFx: 'arrows' });
      });
  }
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function restorePoint(raw: unknown): Point | undefined {
  const value = record(raw);
  if (finite(value?.['x']) && finite(value?.['y'])) return point(value['x'], value['y']);
  return undefined;
}

export function restoreGoblinThrone(raw: unknown): GoblinThrone | undefined {
  const value = record(raw);
  if (!value) return;
  const { mode, round, volley, nextVolleyAt, fightUntil, lateBy } = value;
  if (mode !== 'perch' && mode !== 'landing' && mode !== 'fight' && mode !== 'retreat') return;
  if (!finite(round) || !Number.isInteger(round) || round < 0 || round > 3
    || (mode !== 'perch' && round === 0) || !finite(volley) || !Number.isSafeInteger(volley) || volley < 0
    || !finite(nextVolleyAt) || !finite(fightUntil) || !finite(lateBy)) return;
  if (mode !== 'landing' && mode !== 'retreat') return { mode, round, volley, nextVolleyAt, fightUntil, lateBy };
  const transition = record(value['transition']);
  const start = transition?.['start'];
  const from = restorePoint(transition?.['from']);
  const to = restorePoint(transition?.['to']);
  const damage = transition?.['damage'];
  if (!finite(start) || !from || !to || !finite(damage)) return;
  return { mode, round, volley, nextVolleyAt, fightUntil, lateBy, transition: { start, from, to, damage } };
}
