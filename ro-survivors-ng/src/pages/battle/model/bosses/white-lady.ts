import { vortex, type AreaImpact, type BossCast } from './cast';

const ROSE: AreaImpact = { areaFx: 'rose', sound: 'magnus', volume: 0.25, limit: 3 };
const TAU = Math.PI * 2;

export function jadeFan(cast: BossCast): number {
  const origin = cast.origin();
  const aim = cast.aim();
  const base = Math.atan2(aim.y - origin.y, aim.x - origin.x);
  const order = cast.rng() < 0.5 ? 1 : -1;
  cast.face(aim);
  for (let i = 0; i < 3; i++) {
    const angle = base + order * (i - 1) * 0.9;
    cast.at(i * 150, () => {
      cast.warn({ kind: 'cone', ...origin, angle, radius: 360, halfAngle: 0.45 },
        800 + i * 250, 2.2, ROSE, () => cast.attack());
    });
  }
  return 1800;
}

export function paperCranes(cast: BossCast): number {
  const aim = cast.aim();
  const angles = [0, Math.PI / 4, Math.PI / 2];
  cast.attack();
  for (const [wave, angle] of angles.entries()) {
    const shift = cast.rng() * 230;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    for (let i = -4; i <= 4; i++) {
      const lane = shift + i * 230;
      const center = { x: aim.x - dy * lane, y: aim.y + dx * lane };
      const first = i === -4;
      cast.at(wave * 1250 + (i + 4) * 60, () => {
        cast.warn({
          kind: 'line', x: center.x - dx * 900, y: center.y - dy * 900, angle, radius: 1800, width: 85,
        }, 1000, 2, { areaFx: 'jade_line' }, () => {
          if (first) cast.attack();
          cast.areaEffect({ kind: 'circle', ...center, radius: 85 }, 'rose');
          if (first) cast.effect(center, 85, ROSE);
        });
      });
    }
  }
  return 1200;
}

export function lakeReflection(cast: BossCast): number {
  const origin = cast.origin();
  const aim = cast.aim();
  const base = Math.atan2(aim.y - origin.y, aim.x - origin.x);
  for (let i = 0; i < 2; i++) {
    cast.at(i * 300, () => cast.warn({
      kind: 'cone', ...origin, angle: base + i * Math.PI, radius: 430, halfAngle: Math.PI / 2,
    }, 900 + i * 350, 2.4, { ...ROSE, shake: { durationMs: 200, magnitude: 4 } }, () => cast.attack()));
  }
  return 1750;
}

export function lotusFlower(cast: BossCast): number {
  const origin = cast.origin();
  const base = cast.rng() * TAU;
  for (let wave = 0; wave < 3; wave++) {
    const radius = 130 + wave * 135;
    const count = Math.max(4, Math.floor(TAU * radius / 180));
    cast.at(wave * 500, () => {
      for (let i = 0; i < count; i++) {
        const angle = base + (i + (wave % 2) / 2) * TAU / count;
        const point = { x: origin.x + Math.cos(angle) * radius, y: origin.y + Math.sin(angle) * radius };
        cast.warn({ kind: 'circle', ...point, radius: 55 }, 900, 2, i === 0 ? ROSE : { areaFx: 'rose' },
          i === 0 ? () => {
            cast.attack();
            cast.effect(point, 55, { sound: 'water_spray', volume: 0.35, limit: 3 });
          } : undefined);
      }
    });
  }
  return 2100;
}

export const lakeVortex = vortex(620, 100, 220, 2.6, {
  ...ROSE, shake: { durationMs: 350, magnitude: 5 },
}, 'rose_vortex');

export function floodingLake(cast: BossCast): number {
  const origin = cast.origin();
  const radii = [760, 600, 450, 300];
  cast.announce('battle.announcement.theLakeOverflows');
  cast.effect(origin, 760, { sound: 'waves', volume: 0.4, limit: 2 });
  for (let i = 0; i < radii.length - 1; i++) {
    cast.at(i * 700, () => cast.warn({
      kind: 'ring', ...origin, radius: radii[i]!, innerRadius: radii[i + 1]!,
    }, 1000, 2.6, { ...ROSE, shake: { durationMs: 250, magnitude: 4 } }, () => cast.attack()));
  }
  return 2700;
}
