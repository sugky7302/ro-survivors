import type { BossAtom } from '@entities/monster';

import type { BattleBossArea } from '../../model/battle-state';
import type { BossAtomHost, BossAtomTask } from '../../model/boss-runtime/boss-atom-queue';
import type { Point } from '../../model/boss-runtime/cast';
import type { FestivalCue, FestivalJob } from './festival-encounter-queue';

const turn = Math.PI * 2;

/** 依平面方向計算節慶招式的警示端點。 */
export function festivalOffset(point: Point, angle: number, distance: number): Point {
  return { x: point.x + Math.cos(angle) * distance, y: point.y + Math.sin(angle) * distance };
}

/** 線狀警示從起點向指定方向延伸。 */
export function festivalLine(point: Point, angle: number, radius: number, width: number): Extract<BattleBossArea, { kind: 'line' }> {
  return { kind: 'line', ...point, angle, radius, width };
}

/** 圓形警示共用中心與半徑。 */
export function festivalCircle(point: Point, radius: number): Extract<BattleBossArea, { kind: 'circle' }> {
  return { kind: 'circle', ...point, radius };
}

/** 依節慶腳本鎖定場地與波次。追蹤招式在警示開始時才讀取即時位置。 */
export function startFestivalEncounterAtom(
  atom: Extract<BossAtom, { type: 'FestivalEncounter' }>, context: BossAtomHost,
): void {
  const { now, handle, target, rng } = context;
  const origin = { x: context.source.x, y: context.source.y };
  const heading = Math.atan2(target.y - origin.y, target.x - origin.x);
  /** 登記獨立的預警與命中，區域會同時提供給呈現與傷害判定。 */
  const warn = (
    area: BattleBossArea, delayMs: number, windupMs: number, multiplier: number,
    fx: Extract<BossAtomTask, { type: 'warn' }>['fx'], pose: boolean, cue?: FestivalCue,
  ) => context.enqueue({ type: 'warn', at: now + delayMs, handle, area, windupMs, multiplier, fx, pose, cue });
  /** 會移動或重新追蹤座標的工作保留進場時刻。 */
  const schedule = (delayMs: number, job: FestivalJob) => context.enqueue({ type: 'festival', at: now + delayMs, handle, job });

  switch (atom.script) {
    case 'dragonDance': {
      const side = rng() < 0.5 ? -1 : 1;
      let from = origin;
      for (let i = 0; i < 8; i++) {
        const angle = heading + (i >= 4 ? Math.PI : 0) + side * (i % 2 === 0 ? 0.75 : -0.75);
        const to = festivalOffset(from, angle, 230);
        if (i === 0) context.face(to);
        const startMs = 1400 + i * 220;
        const revealMs = i * 1400 / 8;
        warn(festivalLine(from, angle, 230, 80), revealMs, startMs + 220 - revealMs, 1.8, 'crackerLine', false,
          { kind: 'firecracker', point: to, radius: 80 * 0.7, index: i, audible: i === 0 });
        schedule(startMs, { kind: 'dash', to, durationMs: 220 });
        from = to;
      }
      break;
    }
    case 'firecrackers':
    case 'cakeRain': {
      const fire = atom.script === 'firecrackers';
      context.pose(now);
      for (let i = 0; i < (fire ? 8 : 7); i++) {
        const angle = rng() * turn;
        const offset = i === 0 ? 0 : rng() * (fire ? 210 : 200);
        const dx = Math.cos(angle) * offset;
        const dy = Math.sin(angle) * offset;
        schedule(i * (fire ? 180 : 200), fire
          ? { kind: 'crackerAim', fallback: target, dx, dy, index: i }
          : { kind: 'cakeAim', fallback: target, dx, dy });
      }
      break;
    }
    case 'firecrackerGrid': {
      const shift = rng() * 240;
      context.pose(now);
      for (let wave = 0; wave < 3; wave++) {
        const angle = wave === 1 ? 0 : Math.PI / 2;
        for (let i = -5; i <= 5; i++) {
          const lateral = shift + i * 240 + (wave === 2 ? 120 : 0);
          const from = wave === 1 ? { x: target.x - 1000, y: target.y + lateral }
            : { x: target.x + lateral, y: target.y - 1000 };
          warn(festivalLine(from, angle, 2000, 90), wave * 1100, 1100, 1.8, i === -5 ? 'crackerGridLead' : 'crackerLine', i === -5);
        }
      }
      break;
    }
    case 'starRoots':
    case 'peachBloom': {
      const bloom = atom.script === 'peachBloom';
      const count = bloom ? 4 : 6;
      context.pose(now);
      for (let wave = 0; wave < (bloom ? 8 : 2); wave++) {
        const phase = bloom ? wave * 0.32 : wave * Math.PI / 6;
        for (let i = 0; i < count; i++) {
          const angle = heading + phase + i * turn / count;
          warn(festivalLine(origin, angle, bloom ? 600 : 560, bloom ? 80 : 70),
            wave * (bloom ? 450 : 1300) + i * (bloom ? 0 : 90), bloom ? 800 : 900, 1.8, 'peachLine', i === 0);
        }
      }
      break;
    }
    case 'peachSpiral': {
      const base = rng() * turn;
      context.pose(now);
      for (let i = 0; i < 12; i++) {
        const distance = 90 + i * 38;
        const first = festivalOffset(origin, base + i * 0.5, distance);
        const opposite = festivalOffset(origin, base + Math.PI + i * 0.5, distance);
        warn(festivalCircle(first, 58), i * 160, 900, 1.6, i === 0 ? 'peach' : 'peachQuiet', false);
        warn(festivalCircle(opposite, 58), i * 160, 900, 1.6, 'peachQuiet', false);
      }
      break;
    }
    case 'peachShade': {
      const shelters = Array.from({ length: 4 }, (_, i) => {
        const angle = rng() * turn;
        const distance = i === 0 ? 60 + rng() * 120 : 170 + rng() * (560 - 250);
        const point = festivalOffset(i === 0 ? target : origin, angle, distance);
        const reach = Math.hypot(point.x - origin.x, point.y - origin.y);
        return context.safe(reach > 475
          ? festivalOffset(origin, Math.atan2(point.y - origin.y, point.x - origin.x), 475) : point);
      });
      context.enqueue({ type: 'warn', at: now, handle, area: festivalCircle(origin, 560),
        windupMs: 2600, multiplier: 2.35, fx: 'peachShade', pose: true, shelters });
      for (const point of shelters) warn(festivalCircle(point, 85), 0, 2600, 0, 'safe', false);
      break;
    }
    case 'peachBombardment': {
      const count = 6 + Math.floor(rng() * 3);
      const base = rng() * turn;
      const spread = Math.max(250, 250 / (2 * Math.sin(Math.PI / (count - 1))));
      context.face(target);
      context.pose(now);
      for (let i = 0; i < count; i++) {
        const point = i === 0 ? target
          : context.safe(festivalOffset(target, base + (i - 1) * turn / (count - 1), spread + rng() * 10));
        const height = 320 + rng() * 80;
        const spin = (rng() < 0.5 ? -1 : 1) * (0.006 + rng() * 0.006);
        context.projectile(origin, point, 14, 2000, height, 'peach', spin);
        warn(festivalCircle(point, 100), 0, 2000, 1.9, i === 0 ? 'peach' : 'peachQuiet', false);
      }
      break;
    }
    case 'trackingRoots':
      context.pose(now);
      for (let i = 0; i < 9; i++) schedule(i * 320, { kind: 'rootAim', fallback: target, first: i === 0 });
      break;
    case 'quadrantQuake': {
      const halfAngle = Math.PI / 4;
      for (let wave = 0; wave < 2; wave++) {
        const safeQuadrant = Math.floor(rng() * 4);
        let index = 0;
        for (let quadrant = 0; quadrant < 4; quadrant++) {
          if (quadrant === safeQuadrant) continue;
          const i = index++;
          const angle = heading + wave * halfAngle + quadrant * Math.PI / 2;
          warn({ kind: 'cone', ...origin, angle, halfAngle, radius: 480 }, wave * 2250 + i * 150,
            1000 + i * 300, 2.2, 'woodQuake', true, { kind: 'woodBurst', point: festivalOffset(origin, angle, 480 * 0.55),
              radius: 480 * 0.35, audible: i === 0, delayMs: 0 });
        }
      }
      break;
    }
    case 'rollingLog': {
      const end = festivalOffset(origin, heading, 820);
      const returning = heading + Math.PI + (rng() < 0.5 ? -0.55 : 0.55);
      context.face(target);
      for (const [i, strike] of [{ from: origin, angle: heading }, { from: end, angle: returning }].entries()) {
        warn(festivalLine(strike.from, strike.angle, 820, 120), i * 250, 1000 + i * 170, 2.2, 'woodLine', i === 0,
          { kind: 'woodBurst', point: festivalOffset(strike.from, strike.angle, 820), radius: 120 * 0.7,
            audible: i === 0, delayMs: 420 });
      }
      break;
    }
    case 'thornBark':
      context.guard(5000, 0.6);
      context.pose(now);
      context.woodBurst(origin, context.baseRadius * 1.6, true);
      for (let i = 0; i < 4; i++) schedule(300 + i * 1200, { kind: 'thornRing', innerRadius: context.baseRadius * 0.8 });
      break;
    case 'fallenForest': {
      const phase = rng() * turn;
      for (let i = 0; i < 5; i++) {
        const angle = phase + i * turn / 5;
        const lateral = (i % 2 === 0 ? 1 : -1) * (70 + rng() * 110);
        const from = festivalOffset(festivalOffset(target, angle + Math.PI / 2, lateral), angle, 820 * 0.6);
        const toward = angle + Math.PI;
        warn(festivalLine(from, toward, 820, 110), i * 150, 1200 + i * 300, 2.2, 'fallingWood', true,
          { kind: 'woodBurst', point: festivalOffset(from, toward, 820 * 0.75), radius: 110, audible: i === 0, delayMs: 260 });
      }
      break;
    }
    case 'mochiPounding':
      for (let i = 0; i < 4; i++) {
        const center = i % 2 === 0;
        const area: BattleBossArea = center ? festivalCircle(origin, 170) : { kind: 'ring', ...origin, innerRadius: 170, radius: 390 };
        warn(area, i * 800, 750, 2, i === 0 ? 'mochiQuakeLead' : 'mochiQuake', true,
          i > 0 ? { kind: 'cake', point: origin, radius: center ? 170 : 390 * 0.8 } : undefined);
      }
      break;
    case 'stickyMochi':
      context.pose(now);
      context.rememberRandom();
      for (let i = 0; i < 5; i++) schedule(i * 180, { kind: 'stickyMochi', fallback: target, index: i });
      break;
    case 'mochiPass':
      context.holdPeer();
      context.pose(now);
      for (let i = 0; i < 3; i++) schedule(i * 900, { kind: 'mochiPass', fallback: target, index: i });
      break;
  }
}
