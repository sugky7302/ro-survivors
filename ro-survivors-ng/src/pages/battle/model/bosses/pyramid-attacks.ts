import type { BattleBossArea } from '../battle-state';
import type { BossCast, Factory, Impact, Point } from './cast';

const WARNING = { tint: 'tier3' } as const;
const DAMAGE = { maxHpFraction: 0.3 };
export const PYRAMID_BOSS_IMPACT_SPRITE = 'fx_pyramid_blackbubble';

/** 建立金字塔的暗色泡泡特效，並以原作上下限限制縮放比例。 */
export function pyramidBossImpact(radius: number): Impact {
  return { sprite: { id: PYRAMID_BOSS_IMPACT_SPRITE, scale: Math.max(0.5, Math.min(3.5, radius / 80)), playbackRate: 1 } };
}

/** 原作 pyramidNativeImpact。在指定落點播放暗色泡泡。 */
function pyramidImpact(cast: BossCast, point: Point, radius: number): void {
  cast.effect(point, radius, pyramidBossImpact(radius));
}

/** 原作 dz。從詠唱時的目標位置開始，以固定步長排出圓形和連線。 */
export const tombEcho: Factory = (cast) => {
  const aim = cast.aim();
  cast.face(aim);
  cast.attack();

  const points = [aim];
  const distance = 240;
  const radius = 75;
  const width = 42;
  const windupMs = 1300;
  const intervalMs = 450;
  for (let i = 1; i < 3; i++) {
    const previous = points[i - 1]!;
    const angle = cast.rng() * 2 * Math.PI;
    points.push({ x: previous.x + Math.cos(angle) * distance, y: previous.y + Math.sin(angle) * distance });
  }
  points.forEach((point, i) => {
    cast.at(i * intervalMs, () => {
      cast.warn({ kind: 'circle', ...point, radius }, windupMs, DAMAGE, WARNING,
        () => pyramidImpact(cast, point, radius));
      const previous = points[i - 1];
      if (!previous) return;
      const angle = Math.atan2(point.y - previous.y, point.x - previous.x);
      const line: BattleBossArea = { kind: 'line', ...previous, radius: distance, angle, width };
      const midpoint = { x: (previous.x + point.x) / 2, y: (previous.y + point.y) / 2 };
      cast.warn(line, windupMs, DAMAGE, WARNING, () => pyramidImpact(cast, midpoint, width));
    });
  });
  return windupMs + points.length * intervalMs + 300;
};

/** 原作 rz。前半圓分成兩翼，中間留出 42 度的偏移安全區。 */
export const shadowWings: Factory = (cast) => {
  const origin = cast.origin();
  const aim = cast.aim();
  const direction = Math.atan2(aim.y - origin.y, aim.x - origin.x);
  const gap = 42 * Math.PI / 180;
  const opening = direction + (cast.rng() - 0.5) * (Math.PI - gap - 0.5);
  const radius = 540;
  const windupMs = 1500;

  cast.face(aim);
  cast.attack();
  for (const [from, to] of [
    [direction - Math.PI / 2, opening - gap / 2],
    [opening + gap / 2, direction + Math.PI / 2],
  ] as const) {
    const halfAngle = (to - from) / 2;
    cast.warn({ kind: 'cone', ...origin, angle: from + halfAngle, halfAngle, radius },
      windupMs, DAMAGE, WARNING, () => {
        for (let i = 0; i < 3; i++) {
          const angle = from + (i + 0.5) * (to - from) / 3;
          const point = {
            x: origin.x + Math.cos(angle) * radius * 0.6,
            y: origin.y + Math.sin(angle) * radius * 0.6,
          };
          pyramidImpact(cast, point, radius * 0.22);
        }
      });
  }
  return windupMs + 400;
};

/** 原作 pyramidTombRings。三層警示共用施放中心，逐層向外結算。 */
export const tombRings: Factory = (cast) => {
  const origin = cast.origin();
  const radii = [140, 280, 420];
  const intervalMs = 1200;
  const windupMs = 1500;

  cast.attack();
  radii.forEach((radius, i) => {
    const innerRadius = radii[i - 1] ?? 0;
    cast.at(i * intervalMs, () => {
      cast.warn({ kind: 'ring', ...origin, innerRadius, radius }, windupMs, DAMAGE, WARNING,
        () => pyramidImpact(cast, origin, radius));
    });
  });
  return (radii.length - 1) * intervalMs + windupMs + 300;
};
