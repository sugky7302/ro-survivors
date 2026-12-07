import type { AreaImpact, BossCast, BossDamage, Point } from './cast';

const SHAMAN: AreaImpact = { tint: 'tier3', areaFx: 'shaman' };
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

function offset(point: Point, angle: number, distance: number): Point {
  return { x: point.x + Math.cos(angle) * distance, y: point.y + Math.sin(angle) * distance };
}

function groundImpact(radius: number): AreaImpact {
  return {
    ...SHAMAN, sound: 'ef_soulstrike', volume: 0.4, limit: 3,
    shake: { durationMs: 200, magnitude: Math.min(6, 2 + radius / 50) },
  };
}

export function shamanStorm(cast: BossCast): number {
  const aim = cast.aim();
  const rotation = cast.rng() * Math.PI * 2;
  const damage: BossDamage = { maxHpFraction: 0.25 };
  cast.attack();
  for (let i = 0; i < 9; i++) {
    const point = offset(aim, rotation + i * GOLDEN_ANGLE, 600 * Math.sqrt(i / 8));
    cast.at(i * 250, () => {
      const side = cast.rng() < 0.5 ? -1 : 1;
      const from = { x: side * (90 + cast.rng() * 60), y: -30 - cast.rng() * 40 };
      const height = 280 + cast.rng() * 80;
      cast.at(880, () => cast.ember(point, from, height, 80, 'shaman'));
      cast.warn({ kind: 'circle', ...point, radius: 115 }, 1400, damage, i === 0 ? groundImpact(115) : SHAMAN);
    });
  }
  return 900;
}

export function shamanCluster(cast: BossCast): number {
  const damage: BossDamage = { maxHpFraction: 0.15 };
  cast.attack();
  for (let i = 0; i < 10; i++) {
    cast.at(i * 100, () => {
      const angle = cast.rng() * Math.PI * 2;
      const point = offset(cast.aim(), angle, i === 0 ? 0 : 340 * cast.rng());
      cast.warn({ kind: 'circle', ...point, radius: 95 }, 1250, damage, groundImpact(95));
    });
  }
  return 900;
}

export function shamanGrid(cast: BossCast): number {
  const aim = cast.aim();
  const shift = cast.rng() * 220;
  const damage: BossDamage = { maxHpFraction: 0.35 };
  cast.attack();
  [Math.PI / 4, -Math.PI / 4].forEach((angle, wave) => {
    cast.at(wave * 900, () => {
      for (let i = -5; i <= 5; i++) {
        const lane = offset(aim, angle + Math.PI / 2, shift + i * 220);
        const area = { kind: 'line', ...offset(lane, angle, -1000), radius: 2000, angle, width: 80 } as const;
        cast.warn(area, 1200, damage, { tint: 'tier3', areaFx: 'shaman_line' }, i === -5 ? () => {
          cast.attack();
          cast.effect(lane, 80, {
            sound: 'ef_bash', volume: 0.4, limit: 3, shake: { durationMs: 150, magnitude: 3 },
          });
        } : undefined);
      }
    });
  });
  return 1200;
}
