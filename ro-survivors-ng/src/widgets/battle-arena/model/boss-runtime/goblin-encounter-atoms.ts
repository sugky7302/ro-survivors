import type { BossAtom } from '@entities/monster';

import type { BattleBossArea } from '../battle-state';
import type { BossAtomHost, BossAtomTask } from './boss-atom-queue';
import { circle, goblinDirection, line, offset, goblinSegment } from './goblin-attacks';
import type { GoblinCue, GoblinJob } from './goblin-encounter-queue';
import { THRONE_CENTER, THRONE_RADIUS, throneEdgeDistance } from '../../stages/goblin_throne/encounter';

const turn = Math.PI * 2;
const hammer = { sound: 'hammerfall', volume: 0.3, limit: 3 } as const;
const thunder = { fx: 'str_lightning', sound: 'ef_thunderstorm', volume: 0.3, limit: 4 } as const;

export const furyRadius = THRONE_RADIUS * 1.45;
export const furyDurationMs = (furyRadius - 60) / 196 * 1000;

/** 使用普通招式或王座腳本排程。目標座標依原招式選擇鎖定時機。 */
export function startGoblinEncounterAtom(
  atom: Extract<BossAtom, { type: 'GoblinEncounter' }>, context: BossAtomHost,
): void {
  const { now, handle, target, rng } = context;
  const origin = { x: context.source.x, y: context.source.y };
  const heading = goblinDirection(origin, target);
  /** 區域、效果和真實傷害屬於同一段預警。 */
  const warn = (
    area: BattleBossArea, delay: number, windupMs: number, multiplier: number,
    fx: Extract<BossAtomTask, { type: 'warn' }>['fx'], pose: boolean, goblinCue?: GoblinCue, trueDamage?: number,
  ) => context.enqueue({ type: 'warn', at: now + delay, handle, area, windupMs, multiplier, fx, pose, goblinCue, trueDamage });
  /** 需分幀推進的位置及命中記錄保留到工作結束。 */
  const enqueue = (delay: number, job: GoblinJob) => context.enqueue({ type: 'goblin', at: now + delay, handle, job });
  switch (atom.script) {
    case 'spinSpear': {
      const sign = rng() < 0.5 ? -1 : 1;
      const traceId = context.nextTrace();
      context.pose(now);
      warn(line(origin, heading, 250, 40), 0, 800, 0, 'quiet', false);
      context.trace(traceId, 'spear', [{ kind: 'ring', ...origin, radius: 250, innerRadius: 235 }]);
      enqueue(820, { kind: 'spinSpear', from: origin, heading, sign, traceId, elapsed: 20, hit: false });
      break;
    }
    case 'hook':
      context.face(target);
      warn(line(origin, heading, 520, 46), 0, 750, 0.8, 'goblinHammer', true, { kind: 'hook' });
      break;
    case 'net': {
      const traceId = context.nextTrace();
      const spin = (rng() < 0.5 ? -1 : 1) * 7;
      const angle = rng() * turn;
      context.pose(now);
      context.face(target);
      context.effect(origin, 95, { ...hammer, volume: 0.2 });
      enqueue(20, { kind: 'netFlight', from: origin, to: target, angle, spin, elapsed: 20 });
      warn(circle(target, 95), 0, 950, 0.6, 'quiet', true, { kind: 'net', goal: target, traceId });
      break;
    }
    case 'spears':
      context.pose(now);
      for (let i = 0; i < 3; i++) enqueue(i * 450, { kind: 'startSpears', fallback: target, index: i });
      break;
    case 'lightningTrident':
      context.face(target);
      warn(line(origin, heading, 500, 54), 0, 850, 2.2, 'quiet', true, { kind: 'lightningTrident', fallback: target });
      break;
    case 'spinningTrident': {
      const landing = offset(target, heading, -60);
      const sign = rng() < 0.5 ? -1 : 1;
      const initial = rng() * turn;
      const traceId = context.nextTrace();
      context.face(landing);
      context.pose(now);
      context.effect(origin, 40, hammer);
      enqueue(20, { kind: 'tridentFlight', from: origin, to: landing, sign, elapsed: 20 });
      enqueue(520, { kind: 'startTrident', point: landing, sign, initial, traceId });
      break;
    }
    case 'treasure': {
      const start = rng() * turn;
      const sign = rng() < 0.5 ? -1 : 1;
      context.pose(now);
      context.effect(target, 62, { sound: 'ef_coin', volume: 0.4, limit: 3 });
      for (let i = 0; i < 16; i++) {
        const ratio = i / 15;
        const point = offset(target, start + sign * ratio * 1.75 * turn, 30 + ratio * 230);
        warn(circle(point, 62), 0, 1000 + i * 130, 2.2, 'quiet', false, { kind: 'treasure', point, first: i % 3 === 0 });
      }
      break;
    }
    case 'siege': {
      const side = Math.floor(rng() * 4);
      const gap = 0.5 + (rng() - 0.5) * 0.8;
      const traceId = context.nextTrace();
      context.face(target);
      context.pose(now);
      context.effect(target, 260, { sound: 'mc_loud', volume: 0.35, limit: 2 });
      enqueue(20, { kind: 'siege', center: target, side, gap, traceId, elapsed: 20, hit: false });
      enqueue(3400, { kind: 'tridentBurst', point: target, radius: 150, durationMs: 200, magnitude: 4 });
      break;
    }
    case 'sweep':
      context.face(target);
      warn({ kind: 'cone', ...origin, angle: heading, radius: 250, halfAngle: 0.6 }, 0, 750, 1.5, 'plainSlash', true, { kind: 'sweep', fallback: target });
      break;
    case 'lunges':
      for (let i = 0; i < 3; i++) enqueue(i * 1020, { kind: 'lunge', fallback: target });
      break;
    case 'moat': {
      const center = THRONE_CENTER;
      context.goblinJump(center, 1000, 140, 2.4);
      for (let wave = 0; wave < 4; wave++) {
        const delay = 1250 + wave * 1400;
        const direction = wave % 2 ? 1 : -1;
        enqueue(delay, { kind: 'moatPose' });
        for (const [index, x] of [-1, 1].entries()) {
          const y = x * -direction;
          const from = { x: center.x + (x < 0 ? -THRONE_RADIUS : 0), y: center.y + y * THRONE_RADIUS / 2 };
          const point = { x: center.x + x * THRONE_RADIUS / 2, y: from.y };
          const effects = Array.from({ length: 3 }, () => ({
            x: point.x + (rng() - 0.5) * 537.6, y: point.y + (rng() - 0.5) * 537.6,
          }));
          warn(line(from, 0, THRONE_RADIUS, THRONE_RADIUS), delay, 1100, 2.4, 'quiet', false,
            { kind: 'moat', center: point, effects, first: index === 0 });
        }
      }
      enqueue(6700, { kind: 'moatEnd' });
      break;
    }
    case 'storm':
      context.face(target);
      context.pose(now);
      context.effect(origin, 75, { ...thunder, limit: 3 });
      for (let i = 0; i < 7; i++) enqueue(300 + i * 550, { kind: 'storm', fallback: target,
        dx: (rng() - 0.5) * 30, dy: (rng() - 0.5) * 30, first: i === 0 });
      break;
    case 'fury': {
      const initial = rng() * turn;
      const sign = rng() < 0.5 ? -1 : 1;
      context.goblinJump(THRONE_CENTER, 1000, 140, 2.6);
      for (let i = 0; i < 5; i++) enqueue(1700 + i * 2800, { kind: 'furyStart', heading: initial + sign * i * 0.75, first: i === 0 });
      context.lockFor(1700 + 4 * 2800 + furyDurationMs + 300);
      break;
    }
    case 't3Charge': {
      const angle = rng() * turn;
      const missing = Math.floor(rng() * 5);
      context.face(target);
      context.pose(now);
      for (let row = 0; row < 5; row++) {
        if (row === missing) continue;
        const from = offset(offset(target, angle, -750), angle + Math.PI / 2, (row - 2) * 120);
        warn(line(from, angle, 1500, 120), 0, 1300 + row * 120, 0, 'koboldT3Line', false,
          { kind: 'guards', center: from, radius: 120, first: row === 0 }, 0.3);
      }
      break;
    }
    case 't3Chain':
      startShamanChain(context, 4);
      break;
    case 't3Guard': {
      const base = Math.PI / 4 + (rng() - 0.5) * 0.5;
      context.face(target);
      context.pose(now);
      for (let i = 0; i < 4; i++) {
        const angle = base + i % 2 * Math.PI / 2 + (i >= 2 ? Math.PI / 4 : 0);
        const back = throneEdgeDistance(target, angle + Math.PI) + 192;
        const forward = throneEdgeDistance(target, angle) + 192;
        const area = line(offset(target, angle, -back), angle, back + forward, 110);
        warn(area, 0, i < 2 ? 1500 : 2200, 0, 'koboldT3Line', false,
          { kind: 'guards', center: { x: area.x, y: area.y }, radius: 110, first: i % 2 === 0 }, 0.3);
      }
      break;
    }
  }
}

/** 依施放時的目標登記落雷圓區及相連直線。落雷不會重新瞄準。 */
export function startShamanChain(context: BossAtomHost, count: number): void {
  const { now, handle, target, rng } = context;
  context.face(target);
  context.pose(now);
  const points = [target];
  for (let i = 1; i < count; i++) points.push(offset(points[i - 1]!, rng() * turn, 260));
  for (const [i, point] of points.entries()) {
    const at = now + i * 350;
    context.enqueue({ type: 'warn', at, handle, area: circle(point, 95), windupMs: 1200,
      multiplier: 0, fx: 'koboldT3', pose: false,
      goblinCue: { kind: 'shaman', point, radius: 95, first: i === 0 }, trueDamage: 0.3 });
    if (i > 0) {
      context.enqueue({ type: 'warn', at, handle, area: goblinSegment(points[i - 1]!, point, 54), windupMs: 1200,
        multiplier: 0, fx: 'koboldT3Line', pose: false, trueDamage: 0.3 });
    }
  }
}
