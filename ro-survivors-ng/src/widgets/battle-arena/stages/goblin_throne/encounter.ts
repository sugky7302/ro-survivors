import type { BattleBossArea, BattleGoblinThrone } from '../../model/battle-state';
import { createMulberry32 } from '../../model/deterministic-rng';
import type { Point } from '../../model/boss-runtime/cast';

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

/** 王座過場可調整位置並讀取生命門檻的首領。 */
interface ThroneMonster {
  x: number;
  y: number;
  hp: number;
  readonly maxHp: number;
}

/** 兩個王座階段之間的跳躍及其落地傷害。 */
interface Transition {
  readonly start: number;
  readonly from: Point;
  readonly to: Point;
  readonly damage: number;
}

/** 可隨首領保存的王座階段與箭雨時鐘。 */
export interface GoblinThrone {
  mode: BattleGoblinThrone['mode'];
  round: number;
  volley: number;
  nextVolleyAt: number;
  fightUntil: number;
  lateBy: number;
  transition?: Transition;
}

/** 外圈箭雨的單波計畫。只在執行波次時讀取玩家座標。 */
export type ThroneVolley =
  | { readonly kind: 'parallel'; readonly delayMs: number; readonly facing: number; readonly shift: number }
  | { readonly kind: 'tracking' | 'fan'; readonly delayMs: number; readonly facing: number }
  | { readonly kind: 'salvo'; readonly delayMs: number; readonly facing: number; readonly distance: number };

/** 王座腳本使用同一局的時間、目標、事件與安全落點。 */
interface ThroneHost {
  readonly nowMs: number;
  readonly busyUntil: number;
  readonly seed: number;
  aim(): Point | undefined;
  announce(nameKey: string): void;
  startMvpClock(): void;
  volley(waves: readonly ThroneVolley[]): void;
  impact(center: Point, damage: number): void;
  safe(point: Point): Point;
}

/** 以世界平面座標組合落點。 */
function point(x: number, y: number): Point {
  return { x, y };
}

/** 從落點沿指定方向推進一段距離。 */
function vector(from: Point, angle: number, distance: number): Point {
  return point(from.x + Math.cos(angle) * distance, from.y + Math.sin(angle) * distance);
}

/** 將警示落點約束在王座邊界內。 */
function squareClamp(position: Point, margin: number): Point {
  const r = THRONE_RADIUS - margin;
  return point(
    Math.max(THRONE_CENTER.x - r, Math.min(THRONE_CENTER.x + r, position.x)),
    Math.max(THRONE_CENTER.y - r, Math.min(THRONE_CENTER.y + r, position.y)),
  );
}

/** 計算射線穿越方形王座邊界的有效區間。 */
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

/** 依現在時間與首領生命門檻接上王座初始階段。 */
export function createGoblinThrone(monster: ThroneMonster, now: number): GoblinThrone {
  let round = 0;
  while (round < ROUNDS.length - 1) {
    const phase = ROUNDS[round];
    if (now < phase.start || (now < phase.start + phase.duration && monster.hp > monster.maxHp * phase.hp)) break;
    round++;
  }
  return { mode: 'perch', round, volley: 0, nextVolleyAt: now + 6000, fightUntil: 0, lateBy: 0 };
}

/** 將可變階段投影成畫面只讀資料。 */
export function goblinThroneView(state: GoblinThrone): BattleGoblinThrone {
  return {
    mode: state.mode,
    round: state.round,
    skillSlots: state.mode === 'fight' || state.mode === 'landing' ? ROUNDS[state.round - 1].slots : 0,
  };
}

/** 回傳尚未落地的跳躍警示及剩餘時間。 */
export function throneLandingArea(state: GoblinThrone, now: number): { area: BattleBossArea; remainingMs: number } | undefined {
  const transition = state.transition;
  if (!transition || now >= transition.start + JUMP_WINDUP) return;
  return { area: { kind: 'circle', ...transition.to, radius: 140 }, remainingMs: transition.start + JUMP_WINDUP - now };
}

/** 以跳躍進度計算首領的畫面離地高度。 */
export function throneElevation(state: GoblinThrone, now: number): number {
  if (!state.transition) return 0;
  const elapsed = now - state.transition.start;
  const ratio = Math.max(0, Math.min(1, (elapsed - JUMP_WINDUP + JUMP_FLIGHT) / JUMP_FLIGHT));
  return ratio < 1 ? Math.sin(Math.PI * ratio) * 110 : 0;
}

/** 等待箭雨或下一輪時固定首領位置，並略過尚未到期的王座回呼。 */
export function holdThronePerch(state: GoblinThrone, monster: ThroneMonster, now: number): boolean {
  const next = ROUNDS[state.round];
  if (state.mode !== 'perch' || state.transition || now >= state.nextVolleyAt || (next && now >= next.start)) {
    return false;
  }
  monster.x = THRONE_PERCH.x;
  monster.y = THRONE_PERCH.y;
  return true;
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
    host.volley(planArcherVolley(index, rng));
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

/** 箭雨超出王座可遊玩範圍時裁切直線警示。 */
function volleyLine(origin: Point, angle: number, length: number, width: number): BattleBossArea | undefined {
  const clip = rayBox(origin, angle, length, THRONE_RADIUS + ARROW_PADDING);
  if (!clip || clip.to - clip.from < width) return;
  return { kind: 'line', ...vector(origin, angle, clip.from), angle, radius: clip.to - clip.from, width };
}

/** 原作 zF。以王座自己的亂數選擇角度，不消耗普通首領的選招亂數。 */
function planArcherVolley(index: number, rng: () => number): readonly ThroneVolley[] {
  const angle = rng() * Math.PI * 2;
  switch (index % 4) {
    case 0:
      return [{ kind: 'parallel', delayMs: 0, facing: angle, shift: 0 },
        { kind: 'parallel', delayMs: 1600, facing: angle, shift: 150 }];
    case 1:
      return Array.from({ length: 2 }, (_, round) =>
        ({ kind: 'tracking', delayMs: round * 1300, facing: angle + round * Math.PI / 2 }));
    case 2:
      return Array.from({ length: 2 }, (_, round) =>
        ({ kind: 'fan', delayMs: round * 1600, facing: angle + round * Math.PI }));
    default:
      return Array.from({ length: 6 }, (_, shot) => ({ kind: 'salvo', delayMs: shot * 600,
        facing: rng() * Math.PI * 2, distance: shot ? 60 + rng() * 220 : 0 }));
  }
}

/** 依當下目標重建箭雨預警。空的裁切結果不分配警示識別碼。 */
export function throneVolleyAreas(wave: ThroneVolley, aim: Point): readonly BattleBossArea[] {
  const length = THRONE_RADIUS * 3 + 400;
  const { facing } = wave;
  const areas: BattleBossArea[] = [];
  /** 在場地裁切後保留警示的實際登記順序。 */
  const append = (point: Point, angle: number, reach: number, width: number) => {
    const area = volleyLine(point, angle, reach, width);
    if (area) areas.push(area);
  };
  switch (wave.kind) {
    case 'parallel': {
      const reach = THRONE_RADIUS * 1.42 + 80;
      const extent = THRONE_RADIUS * (Math.abs(Math.sin(facing)) + Math.abs(Math.cos(facing))) + 65;
      const from = vector(THRONE_CENTER, facing, -reach);
      for (let step = -reach + wave.shift; step <= reach; step += 300) {
        if (Math.abs(step) <= extent) append(vector(from, facing + Math.PI / 2, step), facing, reach * 2, 130);
      }
      break;
    }
    case 'tracking': {
      const start = vector(aim, facing, -THRONE_RADIUS - 200);
      for (const step of [-260, 0, 260]) append(vector(start, facing + Math.PI / 2, step), facing, length + 400, 120);
      break;
    }
    case 'fan': {
      const reach = (THRONE_RADIUS + 40) / Math.max(Math.abs(Math.sin(facing)), Math.abs(Math.cos(facing)));
      const from = vector(THRONE_CENTER, facing, reach);
      for (let fan = -2; fan <= 2; fan++) append(from, facing + Math.PI + fan * 0.22, length, 110);
      break;
    }
    case 'salvo': {
      const center = squareClamp(vector(aim, facing, wave.distance), 85);
      areas.push({ kind: 'circle', ...center, radius: 85 });
      break;
    }
  }
  return areas;
}

/** 讀取續玩資料中的物件欄位。 */
function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

/** 拒絕無法作為計時或座標的續玩數值。 */
function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** 還原完整且有限的跳躍落點。 */
function restorePoint(raw: unknown): Point | undefined {
  const value = record(raw);
  if (finite(value?.['x']) && finite(value?.['y'])) return point(value['x'], value['y']);
  return undefined;
}

/** 讀取既有王座快照並忽略無效的階段。 */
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
