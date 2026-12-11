import type { AreaImpact } from './cast';

export const FROST_IMPACT: AreaImpact = {
  fx: 'str_freeze',
  sound: 'ef_frostdiver',
  volume: 0.35,
  limit: 4,
  areaFx: 'wave',
  shake: { durationMs: 180, magnitude: 4 },
};

export const FROST_NOVA_IMPACT: AreaImpact = {
  fx: 'str_freeze',
  sound: 'ef_frostdiver2',
  volume: 0.4,
  limit: 3,
  areaFx: 'wave',
  shake: { durationMs: 220, magnitude: 5 },
};

export const COLD_BOLT_IMPACT: AreaImpact = {
  fx: 'str_waterhit',
  sound: 'ef_icearrow1',
  volume: 0.35,
  limit: 4,
  areaFx: 'wave',
};

export const WIND_CUTTER_IMPACT: AreaImpact = {
  fx: 'str_windhit2',
  sound: 'wx_wind2',
  volume: 0.45,
  limit: 3,
  areaFx: 'wave_cone',
  shake: { durationMs: 180, magnitude: 4 },
};
