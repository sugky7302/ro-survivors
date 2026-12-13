import type { BossAtomFx } from './boss-atom-queue';
import type { AreaImpact } from './cast';
import { deepTideImpacts } from './deep_tide_rift/deep-tide-attacks';
import { festivalImpacts, festivalWoodImpact } from '../modes/festival';
import { toyFactoryImpacts } from './toy_factory/attacks';

const bash = { areaFx: 'slash', sound: 'ef_bash', volume: 0.4, limit: 3 } as const;
const fire = { sound: 'ef_firehit', volume: 0.45, limit: 4 } as const;
const waterRing = { areaFx: 'wave', sound: 'water_spray', volume: 0.4, limit: 3 } as const;

const rose = { areaFx: 'rose', sound: 'magnus', volume: 0.25, limit: 3 } as const;
const waveShake = { durationMs: 250, magnitude: 4 } as const;
const impacts = {
  ...deepTideImpacts,
  tail: { areaFx: 'wave_cone', sound: 'water_spray', volume: 0.4, limit: 3 },
  thunder: { fx: 'str_lightning', sound: 'ef_thunderstorm', volume: 0.3, limit: 4 },
  surf: { areaFx: 'wave_cone', sound: 'waves', volume: 0.45, limit: 2, shake: { durationMs: 200, magnitude: 3 } },
  surfSecondary: { areaFx: 'wave_cone' },
  sword: { ...bash, volume: 0.5, limit: 2, shake: { durationMs: 250, magnitude: 5 } },
  ghostLine: { ...bash, shake: { durationMs: 150, magnitude: 3 } },
  quietSlash: { areaFx: 'slash' },
  shadowCone: bash,
  safe: { tint: 'safe' },
  blazeCone: { ...fire, areaFx: 'blaze_cone', shake: { durationMs: 200, magnitude: 3 } },
  moonHit: { ...fire, areaFx: 'blaze' },
  emberFirst: { ...fire, areaFx: 'blaze' },
  emberNext: { areaFx: 'blaze' },
  plainSlash: { areaFx: 'slash' },
  holy: { fx: 'str_holyhit', sound: 'magnus', volume: 0.3, limit: 3 },
  jelly: { fx: 'fx_smoke', sound: 'water_spray', volume: 0.3, limit: 3 },
  sound: { areaFx: 'sound', sound: 'mc_loud', volume: 0.4, limit: 2 },
  dust: { fx: 'str_dust', sound: 'hammerfall', volume: 0.4, limit: 3 },
  silentDust: { fx: 'str_dust' },
  ...toyFactoryImpacts,
  pyramidRings: { tint: 'tier3' },
  gold: { areaFx: 'gold' },
  dark: { areaFx: 'dark', sound: 'ef_soulstrike', volume: 0.3, limit: 3 },
  pyramid: { tint: 'tier3' },
  darkSmoke: { areaFx: 'dark', sound: 'ef_soulstrike', volume: 0.35, limit: 3 },
  dustCharge: {},
  streakCharge: {},
  flyShadow: { tint: 'shadow', progressMs: 700 },
  flyGust: { areaFx: 'sound', sound: 'mc_loud', volume: 0.3, limit: 3 },
  eggPoison: { tint: 'poison' },
  shamanLead: { tint: 'tier3', areaFx: 'shaman', sound: 'ef_soulstrike', volume: 0.4, limit: 3 },
  shamanArea: { tint: 'tier3', areaFx: 'shaman' },
  shamanLine: { tint: 'tier3', areaFx: 'shaman_line' },
  groundCharge: {},
  waterRing,
  waterHit: { ...waterRing, fx: 'str_waterhit' },
  bubbleSpray: { sound: 'water_spray', volume: 0.4, limit: 3 },
  waterJump: { fx: 'str_waterhit', sound: 'water_spray', volume: 0.4, limit: 3 },
  poisonFog: { areaFx: 'wave' },
  poisonFogLead: waterRing,
  goldExcavate: {},
  quiet: {},
  ...festivalImpacts,
  throneArrows: { areaFx: 'arrows' },
  goblinHammer: { sound: 'hammerfall', volume: 0.3, limit: 3 },
  koboldSlash: { areaFx: 'slash', sound: 'hammerfall', volume: 0.25, limit: 3 },
  chargeLine: { areaFx: 'charge' },
  koboldT3: { tint: 'tier3' },
  koboldT3Line: { tint: 'tier3', areaFx: 'shaman_line' },
  rose,
  roseQuake: { ...rose, shake: { durationMs: 200, magnitude: 4 } },
  roseFlood: { ...rose, shake: waveShake },
  roseQuiet: { areaFx: 'rose' },
  lotusLead: rose,
  jadeLine: { areaFx: 'jade_line' },
  tentacleLead: { sound: 'water_spray', volume: 0.3, limit: 3 },
  tentacle: {},
  krakenCross: { sound: 'waves', volume: 0.4, limit: 2, shake: waveShake },
  krakenOuter: { sound: 'water_spray', volume: 0.45, limit: 3 },
  krakenInner: { areaFx: 'wave_inner', shake: { durationMs: 300, magnitude: 5 } },
  inkCloudLead: { areaFx: 'wave', sound: 'water_spray', volume: 0.4, limit: 3 },
  inkCloud: { areaFx: 'wave' },
  lakeVortex: { ...rose, shake: { durationMs: 350, magnitude: 5 } },
  abyssVortex: { areaFx: 'wave', sound: 'waves', volume: 0.5, limit: 2, shake: { durationMs: 350, magnitude: 5 } },
  burrowStart: { fx: 'str_dust', sound: 'hammerfall', volume: 0.35, limit: 2 },
  ringWave: { areaFx: 'wave', sound: 'waves', volume: 0.45, limit: 2, shake: { durationMs: 250, magnitude: 4 } },
} as const satisfies Record<BossAtomFx, AreaImpact>;

/** 取得預警與命中共用的效果。狐火、月步與塵土依實際半徑計算震動。 */
export function bossAtomImpact(key: BossAtomFx, radius?: number): AreaImpact {
  if (radius !== undefined && key === 'shamanLead') {
    return { ...impacts[key], shake: { durationMs: 200, magnitude: Math.min(6, 2 + radius / 50) } };
  }
  if (radius !== undefined && (key === 'moonHit' || key === 'emberFirst')) {
    return { ...impacts[key], shake: { durationMs: 250, magnitude: Math.min(6, 2 + radius / 50) } };
  }
  if (radius !== undefined && key === 'dust') {
    return { ...impacts.dust, shake: { durationMs: 200, magnitude: Math.min(7, 2 + radius / 40) } };
  }
  if (radius !== undefined && (key === 'tentacle' || key === 'tentacleLead' || key === 'krakenInner')) {
    return { ...tentacleImpact(radius), ...impacts[key] };
  }
  if (radius !== undefined && key === 'wood') return festivalWoodImpact(radius);
  return impacts[key];
}

/** 依落點半徑分別縮放觸手與同位置的水花。 */
function tentacleImpact(radius: number): AreaImpact {
  return { groundSprite: {
    id: 'fx_hydra_atk', scale: Math.max(0.8, radius / 40), playbackRate: 2.2,
    str: { id: 'str_waterhit', scale: Math.max(0.5, radius / 70) },
  } };
}
