import type { BattleBossArea } from '../battle-state';

import { jumpTo, type AreaImpact, type BossCast, type Factory, type Point } from './cast';
import { isInsideBossArea } from './geometry';

const TAU = Math.PI * 2;
const FIRE: AreaImpact = { sound: 'ef_firehit', volume: 0.35, limit: 4 };
const PEACH: AreaImpact = { areaFx: 'peach', sound: 'water_spray', volume: 0.3, limit: 3 };
const FLOUR: AreaImpact = { areaFx: 'flour', sound: 'hammerfall', volume: 0.25, limit: 3 };
const BASH: AreaImpact = { areaFx: 'slash', sound: 'ef_bash', volume: 0.4, limit: 3 };
const GHOST_LINE: AreaImpact = { ...BASH, shake: { durationMs: 150, magnitude: 3 } };
const QUIET_SLASH: AreaImpact = { areaFx: 'slash' };

function direction(from: Point, to: Point): number {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

function offset(from: Point, angle: number, distance: number): Point {
  return { x: from.x + Math.cos(angle) * distance, y: from.y + Math.sin(angle) * distance };
}

function circle(point: Point, radius: number): Extract<BattleBossArea, { kind: 'circle' }> {
  return { kind: 'circle', ...point, radius };
}

function line(point: Point, angle: number, length: number, width: number): BattleBossArea {
  return { kind: 'line', ...point, angle, radius: length, width };
}

function woodImpact(radius: number, audible = true): AreaImpact {
  return audible ? {
    areaFx: 'wood', sound: 'hammerfall', volume: 0.35, limit: 3,
    shake: { durationMs: 200, magnitude: Math.min(6, 2 + radius / 45) },
  } : { areaFx: 'wood' };
}

function woodBurst(cast: BossCast, point: Point, radius: number, audible: boolean): void {
  cast.areaEffect(circle(point, radius), 'wood');
  if (audible) cast.effect(point, radius, woodImpact(radius));
}

export function firecrackerImpact(cast: BossCast, point: Point, radius: number, index: number, audible = true): void {
  const fx = `str_firehit${1 + index % 3}`;
  cast.effect(point, radius, audible ? { ...FIRE, fx } : { fx });
}

export function cakeImpact(cast: BossCast, point: Point, radius: number): void {
  cast.areaEffect(circle(point, radius), 'flour');
}

export function dragonDance(cast: BossCast): number {
  const segmentCount = 8;
  const length = 230;
  const width = 80;
  const windupMs = 1400;
  const travelMs = 220;
  const base = direction(cast.origin(), cast.aim());
  const side = cast.rng() < 0.5 ? -1 : 1;
  let from = cast.origin();
  for (let i = 0; i < segmentCount; i++) {
    const angle = base + (i >= segmentCount / 2 ? Math.PI : 0) + side * (i % 2 === 0 ? 0.75 : -0.75);
    const to = offset(from, angle, length);
    const area = line(from, angle, length, width);
    const startMs = windupMs + i * travelMs;
    const revealMs = i * windupMs / segmentCount;
    if (i === 0) cast.face(to);
    cast.at(revealMs, () => cast.warn(area, startMs + travelMs - revealMs, 1.8, { areaFx: 'blaze_line' },
      () => firecrackerImpact(cast, to, width * 0.7, i, i === 0)));
    cast.at(startMs, () => {
      cast.attack();
      cast.face(to);
      cast.move(cast.origin(), to, 0, travelMs, 'dash');
    });
    from = to;
  }
  return windupMs + segmentCount * travelMs + 300;
}

export function firecrackerGrid(cast: BossCast): number {
  const aim = cast.aim();
  const spacing = 240;
  const halfLength = 1000;
  const shift = cast.rng() * spacing;
  const extent = Math.ceil(halfLength / spacing);
  cast.attack();
  for (let wave = 0; wave < 3; wave++) {
    const angle = wave === 1 ? 0 : Math.PI / 2;
    cast.at(wave * 1100, () => {
      for (let i = -extent; i <= extent; i++) {
        const lateral = shift + i * spacing + (wave === 2 ? spacing / 2 : 0);
        const from = wave === 1
          ? { x: aim.x - halfLength, y: aim.y + lateral }
          : { x: aim.x + lateral, y: aim.y - halfLength };
        const main: AreaImpact = {
          areaFx: 'blaze_line', sound: 'ef_firehit', volume: 0.5, limit: 3,
          shake: { durationMs: 200, magnitude: 4 },
        };
        cast.warn(line(from, angle, halfLength * 2, 90), 1100, 1.8,
          i === -extent ? main : { areaFx: 'blaze_line' }, i === -extent ? () => cast.attack() : undefined);
      }
    });
  }
  return 1200;
}

function peachRoots(
  count: number, length: number, width: number, windupMs: number,
  waves: readonly { angle: number; delayMs: number }[], intervalMs: number,
): Factory {
  return (cast) => {
    const origin = cast.origin();
    const base = direction(origin, cast.aim());
    cast.attack();
    for (const wave of waves) {
      for (let i = 0; i < count; i++) {
        const angle = base + wave.angle + i * TAU / count;
        cast.at(wave.delayMs + i * intervalMs, () => {
          cast.warn(line(origin, angle, length, width), windupMs, 1.8, { areaFx: 'peach_line' },
            i === 0 ? () => cast.attack() : undefined);
        });
      }
    }
    return 1000;
  };
}

export const starRoots = peachRoots(6, 560, 70, 900, [
  { angle: 0, delayMs: 0 }, { angle: Math.PI / 6, delayMs: 1300 },
], 90);
export const peachBloom = peachRoots(4, 600, 80, 800,
  Array.from({ length: 8 }, (_, i) => ({ angle: i * 0.32, delayMs: i * 450 })), 0);

export function peachSpiral(cast: BossCast): number {
  const origin = cast.origin();
  const base = cast.rng() * TAU;
  cast.attack();
  for (let i = 0; i < 12; i++) {
    cast.at(i * 160, () => {
      const first = offset(origin, base + i * 0.5, 90 + i * 38);
      const opposite = offset(origin, base + Math.PI + i * 0.5, 90 + i * 38);
      cast.warn(circle(first, 58), 900, 1.6, i === 0 ? PEACH : { areaFx: 'peach' });
      cast.warn(circle(opposite, 58), 900, 1.6, { areaFx: 'peach' });
    });
  }
  return 1000;
}

export function peachShade(cast: BossCast): number {
  const origin = cast.origin();
  const aim = cast.aim();
  const radius = 560;
  const shelterRadius = 85;
  const windupMs = 2600;
  const shelters = Array.from({ length: 4 }, (_, i) => {
    const angle = cast.rng() * TAU;
    const distance = i === 0 ? 60 + cast.rng() * 120 : 170 + cast.rng() * (radius - 250);
    const point = offset(i === 0 ? aim : origin, angle, distance);
    const reach = Math.hypot(point.x - origin.x, point.y - origin.y);
    return cast.jumpLanding(reach > radius - shelterRadius
      ? offset(origin, direction(origin, point), radius - shelterRadius) : point);
  });
  // 原作 MO 以玩家碰撞半徑 10 縮小安全區的有效範圍。
  const outsideShelters = () => {
    const player = cast.liveAim();
    return Boolean(player && shelters.every(({ x, y }) => Math.hypot(player.x - x, player.y - y) >= shelterRadius - 10));
  };
  cast.warn(circle(origin, radius), windupMs, 2.35, {
    sound: 'hammerfall', volume: 0.5, limit: 2, shake: { durationMs: 300, magnitude: 5 },
  }, () => cast.attack(), outsideShelters);
  for (const shelter of shelters) {
    cast.warn(circle(shelter, shelterRadius), windupMs, 0, { tint: 'safe' });
  }
  return 1000;
}

export function peachBombardment(cast: BossCast): number {
  const aim = cast.aim();
  const count = 6 + Math.floor(cast.rng() * 3);
  const base = cast.rng() * TAU;
  const spread = Math.max(250, 250 / (2 * Math.sin(Math.PI / (count - 1))));
  const origin = cast.origin();
  cast.face(aim);
  cast.attack();
  for (let i = 0; i < count; i++) {
    const point = i === 0 ? aim
      : cast.jumpLanding(offset(aim, base + (i - 1) * TAU / (count - 1), spread + cast.rng() * 10));
    const lift = 320 + cast.rng() * 80;
    const spin = (cast.rng() < 0.5 ? -1 : 1) * (0.006 + cast.rng() * 0.006);
    cast.festivalProjectile(origin, point, 14, 2000, lift, 'peach', spin);
    cast.warn(circle(point, 100), 2000, 1.9, i === 0 ? PEACH : { areaFx: 'peach' });
  }
  return 1000;
}

export function thousandCuts(cast: BossCast): number {
  const aim = cast.aim();
  const base = cast.rng() * Math.PI;
  const side = cast.rng() < 0.5 ? 1 : -1;
  cast.face(aim);
  for (let i = 0; i < 5; i++) {
    const angle = base + side * i * Math.PI / 5;
    cast.at(i * 120, () => {
      cast.warn(line(offset(aim, angle, -380), angle, 760, 60), 900 + i * 160, 1.6, GHOST_LINE, () => cast.attack());
    });
  }
  return 2300;
}

export function wanderingShadows(cast: BossCast): number {
  const aim = cast.aim();
  const base = cast.rng() * TAU;
  const hiddenMs = 2200;
  const places = Array.from({ length: 3 }, (_, i) =>
    cast.jumpLanding(offset(aim, base + i * TAU / 3, 190)));
  cast.effect(cast.origin(), 45, { fx: 'fx_smoke' });
  cast.flight(hiddenMs, 0, 1);
  cast.fade(1, 0, 300);
  for (const [i, place] of places.entries()) {
    const strikeMs = 1200 + i * 500;
    cast.at(300 + i * 175, () => {
      cast.areaEffect(circle(place, 42), 'shadow_smoke');
      cast.warn({ kind: 'cone', ...place, radius: 260, angle: direction(place, aim), halfAngle: 0.45 },
        900 + i * 325, 1.8, BASH);
    });
    cast.at(strikeMs - 150, () => {
      cast.surface(place);
      cast.face(aim);
      cast.attack();
      cast.fade(0, 1, 150);
    });
    if (i < places.length - 1) cast.at(strikeMs, () => cast.fade(1, 0, 280));
  }
  return hiddenMs + 200;
}

export function drawSword(cast: BossCast): number {
  const origin = cast.origin();
  cast.warn({ kind: 'ring', ...origin, radius: 430, innerRadius: 110 }, 1500, 1.9, {
    areaFx: 'slash', sound: 'ef_bash', volume: 0.5, limit: 2, shake: { durationMs: 250, magnitude: 5 },
  }, () => {
    cast.attack();
    cast.areaEffect({ kind: 'ring', ...origin, radius: 270, innerRadius: 258 }, 'slash');
  });
  cast.warn(circle(origin, 110), 1500, 0, { tint: 'safe' });
  return 1800;
}

export function spinningCross(cast: BossCast): number {
  const aim = cast.aim();
  const base = cast.rng() * Math.PI;
  cast.face(aim);
  for (let wave = 0; wave < 2; wave++) {
    cast.at(wave * 750, () => {
      for (let i = 0; i < 2; i++) {
        const angle = base + wave * Math.PI / 4 + i * Math.PI / 2;
        cast.warn(line(offset(aim, angle, -450), angle, 900, 70), 900, 1.8,
          i === 0 ? GHOST_LINE : QUIET_SLASH, () => cast.attack());
      }
    });
  }
  return 1950;
}

export function wanderingSpirit(cast: BossCast): number {
  const aim = cast.aim();
  const gap = cast.rng() * 230;
  cast.attack();
  for (let wave = 0; wave < 2; wave++) {
    const angle = wave === 0 ? Math.PI / 4 : -Math.PI / 4;
    cast.at(wave * 1300, () => {
      for (let i = -5; i <= 5; i++) {
        const from = offset(offset(aim, angle + Math.PI / 2, gap + i * 230), angle, -950);
        cast.warn(line(from, angle, 1900, 70), 1100, 2, i === -5 ? GHOST_LINE : QUIET_SLASH,
          i === -5 ? () => cast.attack() : undefined);
      }
    });
  }
  return 1200;
}

export function logLeap(cast: BossCast): number {
  jumpTo(cast, cast.aim(), 130, 1100, 2.4, woodImpact(130));
  return 1400;
}

export function trackingRoots(cast: BossCast): number {
  cast.attack();
  for (let i = 0; i < 9; i++) {
    cast.at(i * 320, () => cast.warn(circle(cast.aim(), 70), 800, 1.6, woodImpact(70, i === 0)));
  }
  return 1000;
}

export function quadrantQuake(cast: BossCast): number {
  const origin = cast.origin();
  const base = direction(origin, cast.aim());
  const halfAngle = Math.PI / 4;
  const radius = 480;
  const waveMs = 2250;
  for (let wave = 0; wave < 2; wave++) {
    const safeQuadrant = Math.floor(cast.rng() * 4);
    let index = 0;
    for (let quadrant = 0; quadrant < 4; quadrant++) {
      if (quadrant === safeQuadrant) continue;
      const i = index++;
      const angle = base + wave * halfAngle + quadrant * Math.PI / 2;
      cast.at(wave * waveMs + i * 150, () => {
        cast.warn({ kind: 'cone', ...origin, angle, halfAngle, radius }, 1000 + i * 300, 2.2, {
          shake: { durationMs: 200, magnitude: 4 },
        }, () => {
          cast.attack();
          woodBurst(cast, offset(origin, angle, radius * 0.55), radius * 0.35, i === 0);
        });
      });
    }
  }
  return 2 * waveMs;
}

export function rollingLog(cast: BossCast): number {
  const origin = cast.origin();
  const aim = cast.aim();
  const length = 820;
  const width = 120;
  const angle = direction(origin, aim);
  const end = offset(origin, angle, length);
  const returning = angle + Math.PI + (cast.rng() < 0.5 ? -0.55 : 0.55);
  cast.face(aim);
  const strikes = [{ from: origin, angle }, { from: end, angle: returning }];
  for (const [i, strike] of strikes.entries()) {
    cast.at(i * 250, () => {
      cast.warn(line(strike.from, strike.angle, length, width), 1000 + i * 170, 2.2,
        { areaFx: 'wood_line', sound: 'hammerfall', volume: 0.35, limit: 3 }, () => {
          if (i === 0) cast.attack();
          cast.at(420, () => woodBurst(cast, offset(strike.from, strike.angle, length), width * 0.7, i === 0));
        });
    });
  }
  return 2040;
}

export function thornBark(cast: BossCast): number {
  const baseRadius = cast.baseRadius();
  cast.guard(5000, 0.6);
  cast.attack();
  woodBurst(cast, cast.origin(), baseRadius * 1.6, true);
  for (let i = 0; i < 4; i++) {
    cast.at(300 + i * 1200, () => {
      const point = cast.origin();
      cast.warn({ kind: 'ring', ...point, innerRadius: baseRadius * 0.8, radius: 230 }, 700, 1.6, { areaFx: 'wood' },
        () => woodBurst(cast, point, 230 * 0.6, false));
    });
  }
  return 600;
}

export function fallenForest(cast: BossCast): number {
  const aim = cast.aim();
  const base = cast.rng() * TAU;
  const length = 820;
  const width = 110;
  for (let i = 0; i < 5; i++) {
    const angle = base + i * TAU / 5;
    const lateral = (i % 2 === 0 ? 1 : -1) * (70 + cast.rng() * 110);
    const from = offset(offset(aim, angle + Math.PI / 2, lateral), angle, length * 0.6);
    const toward = angle + Math.PI;
    cast.at(i * 150, () => {
      cast.warn(line(from, toward, length, width), 1200 + i * 300, 2.2,
        { areaFx: 'wood_line', shake: { durationMs: 300, magnitude: 6 } }, () => {
          cast.attack();
          cast.at(260, () => woodBurst(cast, offset(from, toward, length * 0.75), width, i === 0));
        });
    });
  }
  return 1200;
}

export function mochiPounding(cast: BossCast): number {
  const origin = cast.origin();
  for (let i = 0; i < 4; i++) {
    const center = i % 2 === 0;
    const area: BattleBossArea = center ? circle(origin, 170) : { kind: 'ring', ...origin, innerRadius: 170, radius: 390 };
    cast.at(i * 800, () => {
      cast.warn(area, 750, 2, {
        ...(i === 0 ? FLOUR : {}), shake: { durationMs: 200, magnitude: 4 },
      }, () => {
        cast.attack();
        if (i > 0) cakeImpact(cast, origin, center ? 170 : 390 * 0.8);
      });
    });
  }
  return 3350;
}

export function stickyMochi(cast: BossCast): number {
  cast.attack();
  for (let i = 0; i < 5; i++) {
    cast.at(i * 180, () => {
      const aim = cast.aim();
      const angle = cast.rng() * TAU;
      const point = cast.jumpLanding(i === 0 ? aim : offset(aim, angle, 60 + cast.rng() * 230));
      const area = circle(point, 85);
      cast.festivalProjectile(cast.origin(), point, 13, 1100, 220, 'mochi', 0.01);
      cast.warn(area, 1100, 1.6, i === 0 ? FLOUR : { areaFx: 'flour' }, () => {
        cast.persist(area, 5000, { style: 'mochi' });
        for (let time = 0; time < 5000; time += 250) {
          cast.at(time, () => {
            const player = cast.liveAim();
            if (player && isInsideBossArea(area, player.x, player.y)) cast.slowPlayer(0.45, 400);
          });
        }
      });
    });
  }
  return 1000;
}

export function mochiPass(cast: BossCast): number {
  const peer = cast.groupPeer();
  const aim = cast.aim();
  cast.attack();
  for (let i = 0; i < 3; i++) {
    cast.at(i * 900, () => {
      const origin = cast.origin();
      const partner = peer?.() ?? {
        x: origin.x + (aim.x - origin.x) * 1.6,
        y: origin.y + (aim.y - origin.y) * 1.6,
      };
      const [from, to] = i % 2 === 0 ? [origin, partner] : [partner, origin];
      const length = Math.max(60, Math.hypot(to.x - from.x, to.y - from.y));
      cast.festivalProjectile(from, to, 13, 1000, 90, 'mochi', 0.008);
      cast.warn(line(from, direction(from, to), length, 110), 1000, 2, undefined, () => {
        cakeImpact(cast, to, 110);
        cakeImpact(cast, { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }, 88);
        if (i === 0) cast.effect(to, 110, FLOUR);
      });
    });
  }
  return 1000;
}

/**
 * 依施放時的位置及亂數建立五段連跳。每段以之前的可落地座標起算。
 */
export function springHopLandings(
  origin: Point, aim: Point, rng: () => number, safe: (point: Point) => Point,
): readonly Point[] {
  const base = direction(origin, aim);
  const stride = Math.max(80, Math.min(170, Math.hypot(aim.x - origin.x, aim.y - origin.y) * 1.15 / 5));
  const side = rng() < 0.5 ? -1 : 1;
  const points: Point[] = [];
  let previous = origin;
  for (let i = 0; i < 5; i++) {
    previous = safe(offset(previous, base + side * (0.8 - 0.4 * i), stride));
    points.push(previous);
  }
  return points;
}

/** 依預先選定的落點排程連跳，以及唱完最後一跳的姿勢。 */
export function springHops(cast: BossCast): number {
  const points = springHopLandings(cast.origin(), cast.aim(), cast.rng, cast.jumpLanding);
  for (const [i, to] of points.entries()) {
    cast.at(i * 120, () => {
      cast.warn(circle(to, 95), 900 + i * 200, 1.8, i === 0 ? {
        fx: 'str_dust', sound: 'hammerfall', volume: 0.4, limit: 3,
        shake: { durationMs: 200, magnitude: 2 + 95 / 40 },
      } : { fx: 'str_dust' });
    });
    cast.at(580 + i * 320, () => {
      cast.face(to);
      cast.move(cast.origin(), to, 0, 320, 'jump', 70);
    });
  }
  cast.at(2180, () => cast.attack());
  return 2480;
}
