import type { AreaImpact, Point } from './cast';

const WATER = { areaFx: 'wave', fx: 'str_waterhit', sound: 'water_spray', volume: 0.35, limit: 3 } satisfies AreaImpact;
const SURGE = { areaFx: 'wave_inner', sound: 'waves', volume: 0.4, limit: 2 } satisfies AreaImpact;
const LORD_WAVE = { areaFx: 'deep_tide_wave', tint: 'deepTide' } satisfies AreaImpact;
const LORD_SURGE = { ...SURGE, ...LORD_WAVE } satisfies AreaImpact;
const PILLAR_WAVE = { ...LORD_WAVE, sound: WATER.sound, volume: WATER.volume, limit: WATER.limit } satisfies AreaImpact;

/** 新舊排程共用深潮的地面特效、音效與預警著色。 */
export const deepTideImpacts = {
  tideWater: WATER, tideSweep: { ...WATER, areaFx: 'wave_cone' }, tideSurge: SURGE,
  tideLordWave: LORD_WAVE, tideLordSurge: LORD_SURGE, tidePillar: PILLAR_WAVE,
} as const satisfies Record<string, AreaImpact>;

/** 以正向距離和橫向距離計算潮波及潮柱的位置。 */
export function offsetTidePoint(origin: Point, angle: number, forward: number, across = 0): Point {
  return {
    x: origin.x + Math.cos(angle) * forward - Math.sin(angle) * across,
    y: origin.y + Math.sin(angle) * forward + Math.cos(angle) * across,
  };
}
