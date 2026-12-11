import type { AreaImpact } from '../../model/boss-runtime/cast';

const FROST_IMPACT: AreaImpact = {
  fx: 'str_freeze',
  sound: 'ef_frostdiver',
  volume: 0.35,
  limit: 4,
  areaFx: 'wave',
  shake: { durationMs: 180, magnitude: 4 },
};

const FROST_NOVA_IMPACT: AreaImpact = {
  fx: 'str_freeze',
  sound: 'ef_frostdiver2',
  volume: 0.4,
  limit: 3,
  areaFx: 'wave',
  shake: { durationMs: 220, magnitude: 5 },
};

const COLD_BOLT_IMPACT: AreaImpact = {
  fx: 'str_waterhit',
  sound: 'ef_icearrow1',
  volume: 0.35,
  limit: 4,
  areaFx: 'wave',
};

const WIND_CUTTER_IMPACT: AreaImpact = {
  fx: 'str_windhit2',
  sound: 'wx_wind2',
  volume: 0.45,
  limit: 3,
  areaFx: 'wave_cone',
  shake: { durationMs: 180, magnitude: 4 },
};

/** 冰暴騎士及卡崙的預警和命中效果。所有可使用這些招式的局型共用。 */
export const toyFactoryImpacts = {
  coldBolt: COLD_BOLT_IMPACT,
  frostNova: FROST_NOVA_IMPACT,
  frostGust: FROST_IMPACT,
  windCutter: WIND_CUTTER_IMPACT,
  stormVortex: { areaFx: 'wave' },
} as const satisfies Record<string, AreaImpact>;
