import type { BossAtom, BossProgramNode } from '@entities/monster';
import { runActionNode } from '@shared/lib/combat-action';

import type { BattleBossArea } from '../battle-state';
import type { AreaImpact } from './cast';
import type { BossAtomFx, BossAtomHost } from './boss-atom-queue';
import { deepTideImpacts } from '../../stages/deep_tide_rift/deep-tide-attacks';
import { stageRegistry } from '../../stages/registry';
import { tentacleImpact } from '../../stages/byalan/kraken-encounter';
import { startFestivalEncounterAtom } from './festival-encounter-atoms';
import { festivalWoodImpact } from './festival-encounter-runtime';
import { startGoblinEncounterAtom, startShamanChain } from './goblin-encounter-atoms';
import { startInkEncounterAtom } from './ink-encounter-atoms';
import { startKoboldEncounterAtom } from './kobold-encounter-atoms';
import { startLakeEncounterAtom } from './lake-encounter-atoms';
import { springHopLandings } from './louyang-attacks';
import { startFieldAtom } from './field-encounter-atoms';
import { startPhaseTwoAtom } from './phase-two-atoms';
import { toyFactoryImpacts } from '../../stages/toy_factory/attacks';
import { startWorkshopAtom } from './workshop-encounter-atoms';
import { startPyramidAtom } from './pyramid-encounter-atoms';

const bash = { areaFx: 'slash', sound: 'ef_bash', volume: 0.4, limit: 3 } as const;
const fire = { sound: 'ef_firehit', volume: 0.45, limit: 4 } as const;
const waterRing = { areaFx: 'wave', sound: 'water_spray', volume: 0.4, limit: 3 } as const;
const coneImpact = { water: 'tail', slash: 'plainSlash', sound: 'sound' } as const;

const rose = { areaFx: 'rose', sound: 'magnus', volume: 0.25, limit: 3 } as const;
const waveShake = { durationMs: 250, magnitude: 4 } as const;
const flour = { areaFx: 'flour', sound: 'hammerfall', volume: 0.25, limit: 3 } as const;
const mochiShake = { durationMs: 200, magnitude: 4 } as const;
const wood = { areaFx: 'wood', sound: 'hammerfall', volume: 0.35, limit: 3 } as const;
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
  crackerLine: { areaFx: 'blaze_line' },
  crackerGridLead: { areaFx: 'blaze_line', sound: 'ef_firehit', volume: 0.5, limit: 3, shake: mochiShake },
  peach: { areaFx: 'peach', sound: 'water_spray', volume: 0.3, limit: 3 },
  peachQuiet: { areaFx: 'peach' },
  peachLine: { areaFx: 'peach_line' },
  peachShade: { sound: 'hammerfall', volume: 0.5, limit: 2, shake: { durationMs: 300, magnitude: 5 } },
  wood,
  woodQuiet: { areaFx: 'wood' },
  woodQuake: { shake: mochiShake },
  woodLine: { ...wood, areaFx: 'wood_line' },
  fallingWood: { areaFx: 'wood_line', shake: { durationMs: 300, magnitude: 6 } },
  mochiQuake: { shake: mochiShake },
  mochiQuakeLead: { ...flour, shake: mochiShake },
  flour,
  flourQuiet: { areaFx: 'flour' },
  cakeRain: { sound: 'hammerfall', volume: 0.25, limit: 3 },
  throneArrows: { areaFx: 'arrows' },
  goblinHammer: { sound: 'hammerfall', volume: 0.3, limit: 3 },
  koboldSlash: { areaFx: 'slash', sound: 'hammerfall', volume: 0.25, limit: 3 },
  chargeLine: { areaFx: 'charge' },
  koboldT3: { tint: 'tier3' },
  koboldT3Line: { tint: 'tier3', areaFx: 'shaman_line' },
  inkEyes: { areaFx: 'ink_burst', sound: 'ef_poisonattack', volume: 0.3, limit: 3 },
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

/** 直接執行原子。排程在接收時定序，落雷則等到投放時才讀取目標座標。 */
export function startBossAtom(atom: BossAtom, context: BossAtomHost): boolean {
  const { handle, now, source, target, fieldStageId } = context;
  switch (atom.type) {
    case 'WorkshopEncounter':
      startWorkshopAtom(atom, context);
      return true;
    case 'FieldEncounter':
      startFieldAtom(atom, context);
      return true;
    case 'PyramidEncounter':
      startPyramidAtom(atom, context);
      return true;
    case 'DeepTide':
      return fieldStageId ? stageRegistry.resolve(fieldStageId)?.encounter?.startBossAtom?.(atom, context) ?? false : false;
    case 'ShamanChain':
      startShamanChain(context, atom.count);
      return true;
    case 'GoblinEncounter':
      startGoblinEncounterAtom(atom, context);
      return true;
    case 'KoboldEncounter':
      startKoboldEncounterAtom(atom, context);
      return true;
    case 'FestivalEncounter':
      startFestivalEncounterAtom(atom, context);
      return true;
    case 'InkEncounter':
      startInkEncounterAtom(atom, context);
      return true;
    case 'LakeEncounter':
      if (stageRegistry.resolve('byalan')?.encounter?.startBossAtom?.(atom, context)) return true;
      startLakeEncounterAtom(atom, context);
      return true;
    case 'SpringHops': {
      const points = springHopLandings(source, target, context.rng, context.safe);
      for (const [index, point] of points.entries()) {
        context.enqueue({ type: 'warn', handle, at: now + index * 120,
          area: { kind: 'circle', ...point, radius: 95 }, windupMs: 900 + index * 200,
          multiplier: 1.8, fx: index === 0 ? 'dust' : 'silentDust', pose: false });
        context.enqueue({ type: 'hop', handle, at: now + 580 + index * 320, to: point, durationMs: 320, height: 70 });
      }
      context.enqueue({ type: 'pose', handle, at: now + 2180 });
      return true;
    }
    case 'Excavate': {
      const sinkMs = 450;
      const resinkMs = 250;
      const interval = atom.windupMs + resinkMs;
      context.enqueue({ type: 'burrow', handle, at: now, durationMs: sinkMs + atom.count * interval, sinkMs });
      for (let index = 0; index < atom.count; index++) {
        context.enqueue({ type: 'excavate', handle, at: now + sinkMs + index * interval,
          fallback: target, radius: atom.radius, windupMs: atom.windupMs, multiplier: atom.multiplier,
          surfaceMs: index + 1 < atom.count ? resinkMs : 0, ...(atom.gold && { gold: atom.gold }) });
      }
      return true;
    }
    case 'Pose':
      context.pose(now);
      return true;
    case 'Summon':
      context.summon(context.rng, atom.minionId);
      return true;
    case 'BubbleSpray':
      context.rememberRandom();
      for (let index = 0; index < atom.count; index++) {
        context.enqueue({ type: 'bubbleWindup', at: now + index * atom.gapMs, handle,
          fallback: context.lockedTarget, radius: atom.radius, halfAngle: atom.halfAngle,
          windupMs: atom.windupMs, multiplier: atom.multiplier,
          spray: { durationMs: atom.durationMs, bubbles: atom.bubbles, last: index === atom.count - 1 } });
      }
      return true;
    case 'FallingCircles':
      context.pose(now);
      for (let wave = 0; wave < atom.count; wave++) {
        const angle = context.rng() * Math.PI * 2;
        const offset = wave === 0 ? 0 : context.rng() * atom.spread;
        context.enqueue({ type: 'aim', handle, at: now + wave * atom.intervalMs, fallback: target,
          dx: Math.cos(angle) * offset, dy: Math.sin(angle) * offset, radius: atom.radius,
          windupMs: atom.windupMs, multiplier: atom.multiplier,
          fx: atom.style === 'poisonFog' && wave === 0 ? 'poisonFogLead' : atom.style });
      }
      return true;
    case 'Cone': {
      const angle = Math.atan2(target.y - source.y, target.x - source.x);
      const fx = coneImpact[atom.style ?? 'water'];
      context.face(target);
      context.enqueue({ type: 'warn', at: now, handle, windupMs: atom.windupMs, multiplier: atom.multiplier,
        area: { kind: 'cone', x: source.x, y: source.y, angle, halfAngle: atom.halfAngle, radius: atom.radius },
        fx, pose: true });
      for (let index = 1; index < (atom.count ?? 1); index++) {
        context.enqueue({ type: 'coneWindup', at: now + index * (atom.gapMs ?? 0), handle,
          fallback: target, radius: atom.radius, halfAngle: atom.halfAngle, windupMs: atom.windupMs,
          multiplier: atom.multiplier, fx });
      }
      return true;
    }
    case 'Circle':
      context.enqueue({ type: 'warn', at: now, handle, windupMs: atom.windupMs, multiplier: atom.multiplier,
        area: { kind: 'circle', x: source.x, y: source.y, radius: atom.radius }, fx: atom.style, pose: true });
      return true;
    case 'Jump': {
      const fx = atom.style === 'blaze' ? 'moonHit' : atom.style === 'water' ? 'waterJump' : atom.style;
      for (let step = 0; step < (atom.count ?? 1); step++) {
        context.enqueue({ type: 'jumpWindup', handle, at: now + step * (atom.gapMs ?? 0), fallback: target,
          radius: atom.radius, windupMs: atom.windupMs, multiplier: atom.multiplier, fx });
      }
      return true;
    }
    case 'DustCharge':
      for (let index = 0; index < (atom.count ?? 1); index++) {
        context.enqueue({ type: 'dustCharge', handle, at: now + index * (atom.gapMs ?? 0),
          fallback: index === 0 ? target : context.lockedTarget, length: atom.length, width: atom.width, windupMs: atom.windupMs,
          multiplier: atom.multiplier, ...(atom.streak && { streak: atom.streak }) });
      }
      return true;
    case 'GroundCharge': {
      const count = atom.count ?? 1;
      if (atom.trail.material === 'fire') context.rememberRandom();
      for (let index = 0; index < count; index++) {
        context.enqueue({ type: 'chargeWindup', at: now + index * (atom.gapMs ?? 0), handle,
          fallback: target, length: atom.length, width: atom.width, windupMs: atom.windupMs,
          multiplier: atom.multiplier, trail: atom.trail, last: index === count - 1 });
      }
      return true;
    }
    case 'RingWaves':
      for (let index = 0; index < atom.radii.length; index++) {
        const area = { kind: 'ring', x: source.x, y: source.y, innerRadius: atom.radii[index - 1] ?? 0,
          radius: atom.radii[index]! } satisfies BattleBossArea;
        context.enqueue({ type: 'warn', at: now + index * atom.intervalMs, handle, area,
          windupMs: atom.windupMs, multiplier: atom.multiplier, fx: 'ringWave', pose: true });
      }
      return true;
    case 'ConeWaves': {
      const aim = Math.atan2(target.y - source.y, target.x - source.x);
      const spacing = 2 * Math.PI / atom.count;
      context.face(target);
      for (let wave = 0; wave < atom.waves; wave++) {
        const direction = aim + (wave % 2) * spacing / 2;
        for (let index = 0; index < atom.count; index++) {
          const area = { kind: 'cone', x: source.x, y: source.y, angle: direction + index * spacing,
            halfAngle: spacing / 4, radius: atom.radius } satisfies BattleBossArea;
          context.enqueue({ type: 'warn', at: now + wave * atom.windupMs, handle, area, windupMs: atom.windupMs,
            multiplier: atom.multiplier, fx: index === 0 ? 'surf' : 'surfSecondary', pose: index === 0 });
        }
      }
      return true;
    }
    default: return startPhaseTwoAtom(atom, context);
  }
}

/** 透過技能原子的共用執行器登記一個首領技能程式。 */
export function startBossProgram(root: BossProgramNode, context: BossAtomHost): boolean {
  return runActionNode(root, context, 1, startBossAtom);
}
