import {
  MONSTER_SUMMON_CAST_LOCK_SEC, MONSTER_SUMMON_RING_RADIUS, MONSTER_SUMMON_SPECS, type MonsterSummonSpec,
} from '@entities/monster';
import type { BattleBossArea, BattleBossAreaFx } from '../battle-state';

import {
  argiopeEggs, argiopeSpit, argiopeWeb, arcingBites, axeFormation, axeTrail, dragonFlyDive, dragonFlyGust,
  hammerWaves, leaderBanner, leaderDuel, leaderRally, leaderSlash, leaderSpin, leaderSword, leaderTripleCut,
  maceGuard, t3ArgiopeRain, t3KoboldCombo, t3LeaderSlash,
} from './geffen-attacks';

import {
  firePatch, goldBurst, jumpTo, vortex, type AreaImpact, type BossAttack, type BossCast, type CircleArea,
  type Factory, type Impact, type Point,
} from './cast';
import { deepTideBosses } from './deep-tide-attacks';
import {
  captureNet, electricMoat, goblinCharge, goblinHook, kingFury, kingLunges, kingSweep, kingTreasure,
  lightningChain, chainLightning, lightningTrident, royalGuard, royalSiege, royalStorm, spearThrow, spinningSpear,
  spinningTrident, steamBoard, steamDrift,
} from './goblin-attacks';

import {
  cakeImpact, dragonDance, drawSword, fallenForest, firecrackerGrid, firecrackerImpact, logLeap, mochiPass,
  mochiPounding, peachBloom, peachBombardment, peachShade, peachSpiral, quadrantQuake, rollingLog, spinningCross,
  springHops, starRoots, stickyMochi, thornBark, thousandCuts, trackingRoots, wanderingShadows, wanderingSpirit,
} from './louyang-attacks';

import {
  inkFrame, inkInEyes, inkSeals, lastStroke, livingPainting, masterpiece, serpentineBrush, snakeCalligraphy, venomStrokes,
} from './snake-lord';
import { floodingLake, jadeFan, lakeReflection, lakeVortex, lotusFlower, paperCranes } from './white-lady';

import { shadowWings, tombEcho, tombRings } from './pyramid-attacks';
import { shamanCluster, shamanGrid, shamanStorm } from './shaman-attacks';
import {
  coldBoltBarrage, frostDiverBurst, frostNova, galeCharge, glacialLeap, stormGust, windCutter,
} from './toy-factory-attacks';

export type { BossAttack, Point } from './cast';

export interface BossPhaseAttack extends Pick<BossAttack, 'nameKey' | 'run'> {
  readonly atHpRatio: number;
  readonly haste?: number;
}

const DUST = { fx: 'str_dust', sound: 'hammerfall', volume: 0.4, limit: 3 } satisfies Impact;
const WATER = { fx: 'str_waterhit', sound: 'water_spray', volume: 0.4, limit: 3 } satisfies Impact;
const HOLY = { fx: 'str_holyhit', sound: 'magnus', volume: 0.3, limit: 3 } satisfies Impact;
const JELLY = { fx: 'fx_smoke', sound: 'water_spray', volume: 0.3, limit: 3 } satisfies Impact;
const SOUND = { areaFx: 'sound', sound: 'mc_loud', volume: 0.4, limit: 2 } satisfies AreaImpact;
const WAVE = {
  areaFx: 'wave', sound: 'waves', volume: 0.45, limit: 2, shake: { durationMs: 250, magnitude: 4 },
} satisfies AreaImpact;
const DARK = { areaFx: 'dark', sound: 'ef_soulstrike', volume: 0.3, limit: 3 } satisfies AreaImpact;
const DARK_SMOKE = { ...DARK, volume: 0.35 } satisfies AreaImpact;
const WATER_RING = { areaFx: 'wave', sound: WATER.sound, volume: WATER.volume, limit: WATER.limit } satisfies AreaImpact;
const WATER_CONE = { ...WATER_RING, areaFx: 'wave_cone' } satisfies AreaImpact;
const THUNDER = { fx: 'str_lightning', sound: 'ef_thunderstorm', volume: 0.3, limit: 4 } satisfies Impact;
const FIRE_SOUND = { sound: 'ef_firehit', volume: 0.45, limit: 4 } satisfies Impact;

function dustImpact(radius: number): Impact {
  return { ...DUST, shake: { durationMs: 200, magnitude: Math.min(7, 2 + radius / 40) } };
}

function blazeImpact(radius: number): AreaImpact {
  return { ...FIRE_SOUND, areaFx: 'blaze', shake: { durationMs: 250, magnitude: Math.min(6, 2 + radius / 50) } };
}

function blazeCone(radius: number, halfAngle: number, windupMs: number, damage: number): Factory {
  return cone(radius, halfAngle, windupMs, damage, {
    ...FIRE_SOUND, areaFx: 'blaze_cone', shake: { durationMs: 200, magnitude: 3 },
  });
}

// 原作 qf 取每個 sprite 的 attack 動作中第一個音效。
export const BOSS_CAST_SOUNDS: ReadonlyMap<string, string> = new Map([
  ['eclipse', 'lunatic_attack'],
  ['angeling', 'poring_attack'],
  ['mastering', 'poring_attack'],
  ['dragon_fly', 'chocho_attack'],
  ['gef_dragon_fly', 'chocho_attack'],
  ['gef_argiope', 'argiope_attack'],
  ['deviace', 'deviace_attack'],
  ['vocal', 'metaller_attack'],
  ['golden_thief_bug', 'hornet_damage'],
  ['penomena', 'hydra_attack'],
  ['drake', 'drake_attack'],
  ['strouf', 'strouf_attack'],
  ['king_dramoh', 'king_dramoh_attack'],
  ['kraken', 'kraken_attack'],
  ['vagabond_wolf', 'wolf_attack'],
  ['skeleton_general', 'skel_soldier_attack'],
  ['cat_o_nine_tail', 'moonlight_attack'],
  ['moonlight', 'moonlight_attack'],
  ['dancing_dragon', 'dancing_dragon_attack'],
  ['live_peach_tree', 'live_peach_tree_stand'],
  ['wanderer', 'wander_man_attack'],
  ['wooden_golem', 'wooden_golem_attack'],
  ['rice_cake_boy', 'rice_cake_boy_attack'],
  ['eddga', 'eddga_attack'],
  ['kobold_mace', 'kobold_attack'],
  ['kobold_axe', 'kobold_attack'],
  ['kobold_hammer', 'kobold_attack'],
  ['kobold_leader', 'kobold_attack'],
  ['goblin_king', 'goblin_king_attack'],
  ['goblin_king_t', 'goblin_king_attack'],
  ['osiris', 'osiris_attack1'],
  ['baphomet', 'baphomet_attack'],
  ['hatii', 'ef_frostdiver'],
  ['stormy_knight', 'wx_wind2'],
  ['t3_caster', 'necromancer_attack'],
  ['tide_merman', 'merman_attack'],
  ['tide_sentry', 'king_dramoh_attack'],
  ['tide_spirit', 'strouf_attack'],
  ['deep_tide_lord', 'kraken_attack'],
]);

function attack(nameKey: string, cooldownSec: number, range: number, run: Factory): BossAttack {
  return { nameKey, cooldownMs: cooldownSec * 1000, range, run };
}

function repeat(count: number, intervalMs: number, run: Factory): Factory {
  return (cast) => {
    const lockMs = run(cast);
    for (let i = 1; i < count; i++) {
      cast.at(i * intervalMs, () => run(cast));
    }
    return (count - 1) * intervalMs + lockMs;
  };
}

function jump(radius: number, windupMs: number, damage: number, impact: AreaImpact): Factory {
  return (cast) => {
    jumpTo(cast, cast.aim(), radius, windupMs, damage, impact);
    return windupMs + 300;
  };
}

type ChargeMaterial = 'dust' | 'gold' | 'water' | 'dark' | 'fire';

function chargeImpact(cast: BossCast, point: Point, radius: number, material: ChargeMaterial, audible: boolean): void {
  switch (material) {
    case 'gold':
      goldBurst(cast, point, radius, audible);
      break;
    case 'water':
      cast.areaEffect({ kind: 'circle', ...point, radius }, 'wave');
      if (audible) cast.effect(point, radius, WATER_RING);
      break;
    case 'dark':
      cast.areaEffect({ kind: 'circle', ...point, radius }, 'dark');
      if (audible) cast.effect(point, radius, DARK_SMOKE);
      break;
    case 'fire': {
      const fx = `str_firehit${1 + Math.floor(cast.rng() * 3)}`;
      cast.effect(point, radius, audible ? { ...FIRE_SOUND, volume: 0.35, fx } : { fx });
      break;
    }
    case 'dust':
      cast.effect(point, radius, audible ? dustImpact(radius) : { fx: DUST.fx });
      break;
  }
}

interface FirePatch {
  readonly durationMs: number;
  readonly multiplier: number;
}

/** 先計算牆前落點，再依同一距離建立預警、位移和沿線特效。 */
function lineCharge(
  length: number, width: number, windupMs: number, damage: number,
  material: ChargeMaterial = 'dust', trail?: FirePatch, streak = false,
): Factory {
  return (cast) => {
    const origin = cast.origin();
    const aim = cast.aim();
    const angle = Math.atan2(aim.y - origin.y, aim.x - origin.x);
    const travelMs = 280;
    const distance = cast.groundChargeDistance?.(origin, angle, length) ?? length;
    const destination = { x: origin.x + Math.cos(angle) * distance, y: origin.y + Math.sin(angle) * distance };
    cast.face(aim);
    const area = { kind: 'line', ...origin, angle, radius: distance, width } as const;
    cast.warn(area, windupMs, damage, undefined, () => {
      cast.attack();
      cast.move(origin, destination, 0, travelMs, 'dash');
      if (material === 'gold') cast.areaEffect(area, 'gold_dash');
      if (streak) cast.areaEffect(area, 'charge');
      const count = Math.max(2, Math.round(distance / (width * 1.6)));
      for (let i = 0; i < count; i++) {
        cast.at((i + 0.5) / count * travelMs, () => {
          const point = cast.origin();
          chargeImpact(cast, point, width / 2, material, i === 0);
          if (trail) firePatch(cast, point, width * 0.55, trail);
        });
      }
    }, () => {
      const target = cast.liveAim();
      return !!target && (cast.clearLine?.(origin, target) ?? true);
    });
    return windupMs + travelMs + 200;
  };
}

interface FallingCircleEffects {
  onWarning?(cast: BossCast, area: CircleArea): void;
  onImpact?(cast: BossCast, area: CircleArea, index: number): void;
}

function fallingCircles(
  count: number, radius: number, windupMs: number, intervalMs: number,
  spread: number, damage: number, impact?: AreaImpact,
  effects?: FallingCircleEffects,
): Factory {
  return (cast) => {
    cast.attack();
    for (let i = 0; i < count; i++) {
      cast.at(i * intervalMs, () => {
        const aim = cast.aim();
        const angle = cast.rng() * Math.PI * 2;
        const offset = i === 0 ? 0 : cast.rng() * spread;
        const area: CircleArea = {
          kind: 'circle',
          x: aim.x + Math.cos(angle) * offset,
          y: aim.y + Math.sin(angle) * offset,
          radius,
        };
        effects?.onWarning?.(cast, area);
        cast.warn(area, windupMs, damage, impact, effects?.onImpact && (() => effects.onImpact?.(cast, area, i)));
      });
    }
    return 900;
  };
}

function bubbles(cast: BossCast): number {
  const origin = cast.origin();
  const aim = cast.aim();
  const angle = Math.atan2(aim.y - origin.y, aim.x - origin.x);
  const halfAngle = 0.32;
  const radius = 420;
  const windupMs = 900;
  const sprayMs = 750;
  cast.face(aim);
  cast.warn({ kind: 'cone', ...origin, angle, halfAngle, radius }, windupMs, 1.6, {
    sound: WATER.sound, volume: WATER.volume, limit: WATER.limit,
  }, () => {
    cast.attack();
    const count = 26;
    for (let i = 0; i < count; i++) {
      cast.at(i / count * sprayMs, () => {
        const direction = angle + (cast.rng() * 2 - 1) * halfAngle * 0.85;
        const distance = radius * (0.45 + cast.rng() * 0.55);
        const size = 9 + cast.rng() * 16;
        const durationMs = 240 + cast.rng() * 300;
        const start = { x: origin.x + Math.cos(direction) * 24, y: origin.y + Math.sin(direction) * 24 };
        const end = { x: origin.x + Math.cos(direction) * distance, y: origin.y + Math.sin(direction) * distance };
        cast.bubble(start, end, size, durationMs);
      });
    }
  });
  return windupMs + sprayMs + 200;
}

function circle(radius: number, windupMs: number, damage: number, impact: AreaImpact): Factory {
  return (cast) => {
    cast.warn({ kind: 'circle', ...cast.origin(), radius }, windupMs, damage, impact, () => cast.attack());
    return windupMs + 200;
  };
}

function cone(radius: number, halfAngle: number, windupMs: number, damage: number, impact: AreaImpact): Factory {
  return (cast) => {
    const origin = cast.origin();
    const aim = cast.aim();
    const angle = Math.atan2(aim.y - origin.y, aim.x - origin.x);
    cast.face(aim);
    cast.warn({ kind: 'cone', ...origin, angle, halfAngle, radius }, windupMs, damage, impact, () => cast.attack());
    return windupMs + 200;
  };
}

/** 原作 Fy。每波使用施放時的同一中心，並以上一波的外半徑為內半徑。 */
function ringWaves(radii: readonly number[], intervalMs: number, windupMs: number, damage: number): Factory {
  return (cast) => {
    const origin = cast.origin();
    radii.forEach((radius, index) => {
      const innerRadius = radii[index - 1] ?? 0;
      cast.at(index * intervalMs, () => {
        cast.warn({ kind: 'ring', ...origin, innerRadius, radius }, windupMs, damage, WAVE, () => cast.attack());
      });
    });
    return (radii.length - 1) * intervalMs + windupMs + 300;
  };
}

/** 原作 wp。淡出後傳送到玩家附近，從新位置顯示落點。 */
function shadowBlink(radius: number, windupMs: number, damage: number, impact: AreaImpact = DARK): Factory {
  return (cast) => {
    const fadeMs = 320;
    cast.areaEffect({ kind: 'circle', ...cast.origin(), radius: 45 }, 'shadow_smoke');
    cast.fade(1, 0, fadeMs);
    cast.at(fadeMs, () => {
      const point = cast.blinkNearTarget(55, 85, 12);
      cast.face(cast.aim());
      cast.fade(0, 1, 150);
      cast.areaEffect({ kind: 'circle', ...point, radius: 45 }, 'shadow_smoke');
      cast.warn({ kind: 'circle', ...point, radius }, windupMs, damage, impact, () => cast.attack());
    });
    return fadeMs + windupMs + 200;
  };
}

/** 原作 D2。每波扇形共用中心。下一波旋轉半格。 */
function coneWaves(count: number, waves: number, radius: number, windupMs: number, damage: number): Factory {
  return (cast) => {
    const origin = cast.origin();
    const target = cast.aim();
    const aim = Math.atan2(target.y - origin.y, target.x - origin.x);
    const spacing = 2 * Math.PI / count;
    cast.face(target);
    for (let wave = 0; wave < waves; wave++) {
      cast.at(wave * windupMs, () => {
        const direction = aim + (wave % 2) * spacing / 2;
        for (let index = 0; index < count; index++) {
          const effect: AreaImpact = index === 0
            ? { ...WAVE, areaFx: 'wave_cone', shake: { durationMs: 200, magnitude: 3 } }
            : { areaFx: 'wave_cone' };
          cast.warn(
            { kind: 'cone', ...origin, angle: direction + index * spacing, halfAngle: spacing / 4, radius },
            windupMs, damage, effect, index === 0 ? () => cast.attack() : undefined,
          );
        }
      });
    }
    return waves * windupMs + 300;
  };
}

const bite = cone(200, 0.5, 700, 1.5, { areaFx: 'slash' });

/** 原作 O2。落地後留下會週期結算的區域。 */
function hazardCircles(radius: number, spread: number, style: 'poison' | 'ink'): Factory {
  return fallingCircles(4, radius, 1000, 350, spread, 1.4, undefined, {
    onImpact: (cast, area, index) => {
      cast.areaEffect(area, 'wave');
      if (index === 0) cast.effect(area, area.radius, WATER_RING);
      cast.persist(area, 6000, { style, damage: { intervalMs: 500, multiplier: 0.3 } });
    },
  });
}

/** 原作 kp。每次取玩家所在處加上偏移，火球在命中前 520 ms 出現。 */
function emberRain(
  count: number, radius: number, windupMs: number, intervalMs: number, spread: number,
  damage: number, fireMs: number, ballSize = 800,
): Factory {
  return (cast) => {
    cast.rng(); // 原作先取一個起始角度，這個分支再為各落點抽角度。
    return fallingCircles(count, radius, windupMs, intervalMs, spread, damage, undefined, {
      onWarning: (cast, area) => {
        const sign = cast.rng() < 0.5 ? -1 : 1;
        const offset = { x: sign * (90 + cast.rng() * 60), y: -30 - cast.rng() * 40 };
        const height = 280 + cast.rng() * 80;
        cast.at(windupMs - 520, () => cast.ember(area, offset, height, area.radius * 0.28 * ballSize / 800));
      },
      onImpact: (cast, area, index) => {
        cast.areaEffect(area, 'blaze');
        if (index === 0) cast.effect(area, area.radius, blazeImpact(area.radius));
        firePatch(cast, area, area.radius * 0.8, { durationMs: fireMs, multiplier: damage * 0.2 });
      },
    })(cast);
  };
}

/** 原作 _f。水花與地刺在同一落點，分別依落點半徑縮放。 */
export function tentacleImpact(radius: number): Impact {
  return { groundSprite: {
    id: 'fx_hydra_atk', scale: Math.max(0.8, radius / 40), playbackRate: 2.2,
    str: { id: 'str_waterhit', scale: Math.max(0.5, radius / 70) },
  } };
}

/** 原作 pO。每列依序預警。整次施放只能命中一次。 */
function tentacleRows(cast: BossCast): number {
  const origin = cast.origin();
  const target = cast.aim();
  const heading = Math.atan2(target.y - origin.y, target.x - origin.x);
  cast.face(target);
  cast.attack();
  let hit = false;
  const hitOnce = () => {
    if (hit) return false;
    hit = true;
    return true;
  };
  for (let column = 0; column < 3; column++) {
    const angle = heading + (column - 1) * 0.4;
    for (let row = 0; row < 6; row++) {
      const distance = (row + 1) * 95;
      const area = {
        kind: 'circle', radius: 52,
        x: origin.x + Math.cos(angle) * distance, y: origin.y + Math.sin(angle) * distance,
      } as const;
      cast.at(row * 180, () => {
        if (!cast.isWalkable(area)) return;
        const effect = tentacleImpact(area.radius);
        const impact = column === 0 ? { ...effect, sound: 'water_spray', volume: 0.3, limit: 3 } : effect;
        cast.warn(area, 900, 1.8, impact, undefined, hitOnce);
      });
    }
  }
  return 2100;
}

/** 原作 mO。預警以施放時的玩家位置為中心，第二條旋轉 90 度。 */
function crossWaves(cast: BossCast): number {
  const center = cast.aim();
  const angle = cast.rng() * Math.PI;
  cast.face(center);
  for (let wave = 0; wave < 2; wave++) {
    const direction = angle + wave * Math.PI / 2;
    const area = {
      kind: 'line', angle: direction, radius: 760, width: 90,
      x: center.x - Math.cos(direction) * 380, y: center.y - Math.sin(direction) * 380,
    } as const;
    cast.at(wave * 700, () => {
      cast.warn(area, 1100, 2.2, { sound: 'waves', volume: 0.4, limit: 2, shake: WAVE.shake }, () => {
        cast.attack();
        const radius = area.width * 0.6;
        const impact = tentacleImpact(radius);
        for (let index = 0; index <= 4; index++) {
          const distance = area.radius * index / 4;
          cast.effect({ x: area.x + Math.cos(direction) * distance, y: area.y + Math.sin(direction) * distance }, radius, impact);
        }
      });
    });
  }
  return 2100;
}

/** 原作 yO。外環結算後才顯示內圈預警。 */
function innerWave(cast: BossCast): number {
  const center = cast.aim();
  cast.face(center);
  const outer = { kind: 'ring', ...center, radius: 230, innerRadius: 95 } as const;
  cast.warn(outer, 1300, 2, { sound: 'water_spray', volume: 0.45, limit: 3 }, () => {
    cast.attack();
    const distance = (outer.radius + outer.innerRadius) / 2;
    const radius = (outer.radius - outer.innerRadius) * 0.6;
    const impact = tentacleImpact(radius);
    for (let index = 0; index < 10; index++) {
      const angle = index * Math.PI * 2 / 10;
      cast.effect({ x: center.x + Math.cos(angle) * distance, y: center.y + Math.sin(angle) * distance }, radius, impact);
    }
    cast.warn({ kind: 'circle', ...center, radius: 95 }, 900, 2.5, {
      ...tentacleImpact(95), areaFx: 'wave_inner', shake: { durationMs: 300, magnitude: 5 },
    });
  });
  return 2500;
}

const abyssVortex = vortex(650, 110, 230, 3, {
  ...WAVE, volume: 0.5, shake: { durationMs: 350, magnitude: 5 },
});

/** 原作 xp。每次從地下出現前重新鎖定玩家位置。 */
function excavation(count: number, radius: number, windupMs: number, damage: number, gold: boolean): Factory {
  return (cast) => {
    const sinkMs = 450;
    const resinkMs = 250;
    const durationMs = sinkMs + count * (windupMs + resinkMs);
    cast.burrow(durationMs, sinkMs);
    cast.effect(cast.origin(), 70, { fx: DUST.fx, sound: 'hammerfall', volume: 0.35, limit: 2 });
    for (let index = 0; index < count; index++) {
      cast.at(sinkMs + index * (windupMs + resinkMs), () => {
        const area: CircleArea = { kind: 'circle', ...cast.aim(), radius };
        if (gold) cast.at(Math.max(0, windupMs - 520), () => cast.areaEffect(area, 'gold_drop'));
        cast.warn(area, windupMs, damage, undefined, () => {
          cast.surface(area, index + 1 < count ? resinkMs : undefined);
          cast.attack();
          if (gold) goldBurst(cast, area, radius);
          cast.effect(area, radius * 0.8, gold ? { fx: DUST.fx } : dustImpact(radius * 0.8));
        });
      });
    }
    return durationMs + 300;
  };
}

/** 原作 bO。蓄力期間減傷 75%，解除後由原地爆發。 */
function goldShell(cast: BossCast): number {
  const area = { kind: 'circle', ...cast.origin(), radius: 230 } as const;
  cast.guard(4500, 0.75);
  cast.effect(area, area.radius, { sound: 'ef_coin2', volume: 0.5, limit: 2 });
  cast.warn(area, 4500, 2.6, undefined, () => {
    cast.guard(0, 0);
    cast.attack();
    goldBurst(cast, area, area.radius);
    cast.effect(area, area.radius, { shake: { durationMs: 350, magnitude: 7 } });
  });
  return 4800;
}

/** 原作 vO。每波交替使用棋盤的奇偶格。 */
function greed(cast: BossCast): number {
  const center = cast.aim();
  const size = 95;
  const windupMs = 1000;
  cast.attack();
  for (let wave = 0; wave < 3; wave++) {
    cast.at(wave * 1050, () => {
      let firstTile = true;
      for (let column = -2; column <= 2; column++) {
        for (let row = -2; row <= 2; row++) {
          if ((column + row + 4) % 2 !== wave % 2) continue;
          const point = { x: center.x + column * size, y: center.y + row * size };
          const area = { kind: 'line', x: point.x - size / 2, y: point.y, radius: size, width: size, angle: 0 } as const;
          const audible = firstTile;
          firstTile = false;
          cast.at(windupMs - 520, () => cast.areaEffect(area, 'gold_drop'));
          cast.warn(area, windupMs, 1.6, { areaFx: 'gold' }, () => {
            if (audible) cast.effect(point, size / 2, {
              sound: 'ef_coin', volume: 0.5, limit: 3, shake: { durationMs: 150, magnitude: 3 },
            });
          });
        }
      }
    });
  }
  return 1200;
}

function goldMandibles(cast: BossCast): number {
  const origin = cast.origin();
  const aim = cast.aim();
  const angle = Math.atan2(aim.y - origin.y, aim.x - origin.x);
  const radius = 235;
  const halfAngle = 0.65;
  const reach = radius * 0.6;
  cast.face(aim);
  cast.warn({ kind: 'cone', ...origin, angle, radius, halfAngle }, 900, 2.4, { areaFx: 'gold' }, () => {
    cast.attack();
    const point = { x: origin.x + Math.cos(angle) * reach, y: origin.y + Math.sin(angle) * reach };
    goldBurst(cast, point, Math.max(radius * 0.2, Math.min(radius * 0.4, reach * Math.sin(halfAngle))));
  });
  return 1100;
}

function dragonFlyAttacks(geffen: boolean): BossAttack[] {
  const dive = geffen ? lineCharge(420, 75, 700, 1.7) : lineCharge(400, 70, 750, 1.6);
  return [
    attack('Picado', geffen ? 8 : 9, 480, repeat(3, geffen ? 800 : 850, dive)),
    attack('Zumbido', geffen ? 9 : 10, geffen ? 210 : 200,
      circle(geffen ? 185 : 175, geffen ? 1250 : 1300, geffen ? 2.2 : 2.1, SOUND)),
    attack('Aguijonazo', geffen ? 6 : 7, 280,
      cone(geffen ? 270 : 260, 0.45, geffen ? 800 : 850, geffen ? 2 : 1.9, { areaFx: 'slash' })),
  ];
}

const goblinKingAttacks = {
  lightning: { ...attack('Tridente relámpago', 8, 560, lightningTrident), throneBusyMs: 1150 },
  spinning: { ...attack('Tridente giratorio', 13, 650, spinningTrident), throneBusyMs: 820 },
  treasure: attack('Tesoro del rey', 12, 700, kingTreasure),
  siege: { ...attack('Cerco real', 14, 700, royalSiege), throneBusyMs: 800 },
  sweep: attack('Barrido del tridente', 3.5, 270, kingSweep),
};

// 原作 Ec。每隻頭目依原作順序登記招式。
const catalog = new Map<string, BossAttack[]>([
  ...deepTideBosses,
  ['eclipse', [
    attack('Salto lunar', 7, 460, jump(95, 1300, 2.2, dustImpact(95))),
    attack('Embestida', 8, 420, lineCharge(420, 80, 1100, 2)),
    attack('Luna llena', 11, 650, fallingCircles(5, 62, 1050, 350, 140, 1.6, HOLY)),
  ]],
  ['toad', [
    attack('Chorro de burbujas', 8, 420, repeat(2, 1350, bubbles)),
    attack('Salto del sapo', 10, 480, repeat(2, 1150, jump(90, 950, 1.9, WATER))),
    attack('Croar', 11, 210, circle(185, 1400, 2.2, SOUND)),
  ]],
  ['dragon_fly', dragonFlyAttacks(false)],
  ['gef_dragon_fly', [
    ...dragonFlyAttacks(true),
    attack('Vuelo rasante', 12, 620, lineCharge(620, 90, 950, 2.2, 'dust', undefined, true)),
    attack('Sombra en picado', 11, 650, dragonFlyDive),
    attack('Aleteo', 9, 320, dragonFlyGust),
  ]],
  ['gef_argiope', [
    attack('Mordisco tóxico', 6, 280, arcingBites),
    attack('Escupitajo venenoso', 9, 600, argiopeSpit),
    attack('Telaraña', 11, 600, argiopeWeb),
    { ...attack('Saco de huevos', 18, 700, argiopeEggs), fieldOnly: true },
  ]],
  ['kobold_axe', [
    attack('Hachazo', 5, 240, cone(230, 0.55, 750, 1.8, { areaFx: 'slash' })),
    attack('Grieta', 9, 600, axeTrail),
    attack('Carga en formación', 14, 600, axeFormation),
  ]],
  ['kobold_hammer', [
    attack('Martillazo', 6, 230, cone(220, 0.5, 850, 2, { areaFx: 'slash' })),
    attack('Ondas sísmicas', 10, 400, hammerWaves),
  ]],
  ['kobold_mace', [
    attack('Mazazo', 5, 240, cone(230, 0.55, 750, 1.8, { areaFx: 'slash' })),
    attack('Guardia', 11, 300, maceGuard),
  ]],
  ['kobold_leader', [
    attack('Gran tajo', 7, 480, leaderSlash),
    attack('Torbellino de acero', 12, 420, leaderSpin),
    attack('Triple corte', 9, 520, leaderTripleCut),
    attack('Espada giratoria', 11, 620, leaderSword),
    { ...attack('Estandarte de la tribu', 25, 900, leaderBanner), fieldOnly: true },
  ]],
  ['vocal', [
    attack('Canto ensordecedor', 9, 210, circle(175, 1500, 2.2, SOUND)),
    attack('Saltos de grillo', 10, 460, repeat(3, 1050, jump(78, 900, 1.6, dustImpact(78)))),
    attack('Chirrido', 7, 330, cone(320, 0.42, 1100, 2, SOUND)),
  ]],
  ['mastering', [
    attack('Rebote gelatinoso', 8, 480, repeat(3, 1100, jump(92, 1000, 1.9, dustImpact(92)))),
    attack('Lluvia de Porings', 10, 650, fallingCircles(8, 60, 1100, 200, 180, 1.6, JELLY)),
    attack('Aplastamiento', 7, 200, circle(160, 1400, 2.4, dustImpact(160))),
    attack('Gran salto', 11, 650, jump(140, 1500, 2.8, dustImpact(140))),
    attack('Ondas de gelatina', 14, 600, ringWaves([160, 320, 480], 1300, 2400, 2.2)),
  ]],
  ['tarou_bite', [
    attack('Mordisco', 5, 220, bite),
    attack('Carrera rabiosa', 9, 480, repeat(3, 900, lineCharge(420, 80, 800, 1.7))),
  ]],
  ['tarou_plague', [
    attack('Mordisco', 5, 220, bite),
    attack('Peste de cloaca', 9, 650, hazardCircles(75, 160, 'poison')),
  ]],
  ['tarou_burrow', [
    attack('Mordisco', 5, 220, bite),
    { ...attack('Madriguera', 11, 650, excavation(2, 85, 950, 1.8, false)), fieldOnly: true },
  ]],
  ['golden_thief_bug', [
    { ...attack('Excavación dorada', 14, 650, excavation(3, 95, 1100, 2.2, true)), fieldOnly: true },
    { ...attack('Caparazón de oro', 18, 700, goldShell), fieldOnly: true },
    attack('Codicia', 13, 650, greed),
    attack('Embestida dorada', 10, 520, repeat(3, 1250, lineCharge(480, 100, 900, 2, 'gold'))),
    attack('Mandíbulas de oro', 6, 250, goldMandibles),
  ]],
  ['ghostring', [
    attack('Lamento', 9, 220, circle(185, 1500, 2.3, DARK)),
    attack('Toque fantasma', 9, 650, fallingCircles(5, 66, 1000, 300, 150, 1.7, DARK)),
    attack('Desvanecerse', 8, 650, shadowBlink(150, 1100, 2.2)),
  ]],
  ['penomena', [
    attack('Tentáculos', 7, 650, fallingCircles(5, 70, 1000, 300, 160, 1.7, { ...WATER, areaFx: 'wave' })),
    { ...attack('Raíces del fondo', 11, 650, excavation(3, 95, 1000, 2, true)), fieldOnly: true },
    attack('Marea venenosa', 10, 600, ringWaves([180, 360, 540], 1400, 2600, 2)),
  ]],
  ['drake', [
    attack('Sablazo', 6, 500, cone(480, 0.5, 750, 2.4, { areaFx: 'slash' })),
    attack('Remolino', 16, 680, ringWaves([170, 340, 510, 680], 1600, 3300, 2.6)),
    attack('Oleaje', 13, 720, coneWaves(4, 3, 700, 1500, 2.2)),
  ]],
  ['deviace', [
    attack('Mordisco voraz', 5, 230, cone(210, 0.5, 750, 1.6, WATER_CONE)),
    attack('Embestida abisal', 9, 480, repeat(3, 900, lineCharge(420, 80, 800, 1.7, 'water'))),
    attack('Remolino', 11, 220, circle(190, 1400, 2.2, WATER_RING)),
  ]],
  ['strouf', [
    attack('Coletazo', 6, 260, cone(240, 0.65, 900, 2, WATER_CONE)),
    attack('Thunderstorm', 9, 650, fallingCircles(3, 105, 1100, 350, 230, 2, THUNDER)),
    attack('Marejada', 13, 650, coneWaves(3, 3, 620, 1500, 2)),
  ]],
  ['king_dramoh', [
    attack('Pinzazo', 6, 260, cone(250, 0.6, 950, 2.2, WATER_CONE)),
    attack('Carga del rey', 9, 520, lineCharge(500, 100, 1000, 2.2, 'water')),
    attack('Burbujas', 10, 650, fallingCircles(6, 64, 1050, 300, 160, 1.7, WATER_RING)),
    attack('Pinzas de hierro', 12, 240, circle(215, 1500, 2.4, WATER_RING)),
  ]],
  ['kraken', [
    attack('Hileras de tentáculos', 8, 700, tentacleRows),
    attack('Latigazo cruzado', 7, 650, crossWaves),
    attack('Nube de tinta', 12, 650, hazardCircles(80, 170, 'ink')),
    attack('Abrazo del Kraken', 13, 650, innerWave),
    attack('Vórtice del abismo', 17, 600, abyssVortex),
  ]],
  ['angeling', [
    attack('Luz sagrada', 8, 650, fallingCircles(4, 72, 1000, 600, 0, 1.8, HOLY)),
    attack('Salto angelical', 8, 460, jump(95, 1200, 2.2, HOLY)),
    attack('Juicio del cielo', 11, 210, circle(170, 1500, 2.4, HOLY)),
  ]],
  ['deviling', [
    attack('Bola oscura', 8, 650, fallingCircles(6, 64, 1050, 250, 160, 1.7, DARK_SMOKE)),
    attack('Salto diabólico', 8, 460, jump(95, 1150, 2.2, DARK_SMOKE)),
    attack('Carga infernal', 9, 460, lineCharge(460, 90, 1000, 2.2, 'dark')),
  ]],
  ['vagabond_wolf', [
    attack('Dentelladas', 6, 230, repeat(3, 500, cone(210, 0.5, 650, 1.3, { areaFx: 'slash' }))),
    attack('Salto del lobo', 9, 480, repeat(2, 1100, jump(90, 1000, 2.2, dustImpact(90)))),
    attack('Carrera salvaje', 9, 520, lineCharge(520, 90, 900, 2.2)),
    attack('Golpe de tierra', 11, 230, circle(210, 1400, 2.4, dustImpact(210))),
  ]],
  ['skeleton_general', [
    attack('Tajo del general', 6, 250, cone(240, 0.6, 900, 2.2, { areaFx: 'slash' })),
    attack('¡A la carga!', 9, 500, lineCharge(500, 90, 1000, 2.2)),
    attack('¡Arqueros, disparad!', 11, 650, fallingCircles(7, 60, 1100, 200, 170, 1.5, dustImpact(60))),
  ]],
  ['cat_o_nine_tail', [
    attack('Zarpazos', 6, 240, repeat(2, 550, blazeCone(220, 0.55, 700, 1.5))),
    attack('Fuego de zorro', 10, 650, emberRain(6, 60, 1050, 250, 170, 1.5, 2000, 520)),
    attack('Paso de zorro', 9, 650, shadowBlink(150, 1000, 2.2, blazeImpact(150))),
    attack('Nueve colas', 12, 240, circle(220, 1400, 2.4, blazeImpact(220))),
  ]],
  ['goblin_leader', [
    attack('Lanza giratoria', 8, 260, spinningSpear),
    attack('Garfio', 9, 520, goblinHook),
    attack('Red de captura', 12, 600, captureNet),
    attack('Lanzas arrojadizas', 10, 650, spearThrow),
  ]],
  ['goblin_king', [
    goblinKingAttacks.lightning, goblinKingAttacks.spinning, goblinKingAttacks.treasure,
    goblinKingAttacks.siege, goblinKingAttacks.sweep,
  ]],
  ['goblin_king_t', [
    goblinKingAttacks.sweep, goblinKingAttacks.lightning, goblinKingAttacks.spinning,
    goblinKingAttacks.treasure, goblinKingAttacks.siege,
    attack('Estocadas del rey', 9, 520, kingLunges),
    { ...attack('Foso electrificado', 16, 2000, electricMoat), throneBusyMs: 2350 },
    attack('Tormenta real', 15, 2000, royalStorm),
    attack('Furia del rey', 18, 2000, kingFury),
  ]],
  ['goblin_steamrider', [
    attack('Embestida de vapor', 7, 560, repeat(2, 1000, lineCharge(560, 100, 900, 2.3, 'fire',
      { durationMs: 3000, multiplier: 0.3 }))),
    attack('Derrape', 12, 650, steamDrift),
    attack('Tablero de vapor', 11, 650, steamBoard),
  ]],
  ['bacsojin', [
    attack('Abanico de jade', 7, 420, jadeFan),
    attack('Grullas de papel', 12, 800, paperCranes),
    attack('Reflejo del lago', 10, 420, lakeReflection),
    attack('Flor de loto', 13, 650, lotusFlower),
  ]],
  ['dark_snake_lord', [
    attack('Trazos venenosos', 10, 800, venomStrokes),
    attack('Caligrafía de la serpiente', 14, 800, snakeCalligraphy),
    attack('Pinceladas serpenteantes', 10, 800, serpentineBrush),
    { ...attack('Pintura viviente', 16, 800, livingPainting), summon: true, fieldOnly: true },
    attack('Sellos de tinta', 22, 800, inkSeals),
    attack('Tinta en los ojos', 15, 700, inkInEyes),
  ]],
  ['t3_caster', [
    attack('Tormenta chamánica', 9, 4000, shamanStorm),
    attack('Racimo chamánico', 7, 4000, shamanCluster),
    attack('Rejilla chamánica', 8, 4000, shamanGrid),
  ]],
  ['orc_hero', [
    attack('Hachazo', 6, 270, cone(260, 0.6, 1000, 2.6, { areaFx: 'slash' })),
    attack('Grito de guerra', 11, 260, circle(230, 1600, 2.4, SOUND)),
    attack('Carga orca', 8, 520, lineCharge(520, 110, 1000, 2.4)),
    attack('Salto del héroe', 9, 480, jump(110, 1300, 2.6, dustImpact(110))),
  ]],
  ['osiris', [
    attack('Maldición de la momia', 9, 650, fallingCircles(8, 66, 1100, 220, 200, 1.7, DARK_SMOKE)),
    attack('Arenas del desierto', 11, 260, circle(225, 1600, 2.4, dustImpact(225))),
    attack('Teletransporte', 8, 480, jump(100, 1100, 2.4, DARK_SMOKE)),
  ]],
  // 原作 main-B5fPZH1M.js @396550：巴風特四招（Tormenta oscura / Guadaña / Embestida / Terremoto）
  ['baphomet', [
    attack('Tormenta oscura', 10, 700, fallingCircles(12, 76, 1200, 150, 250, 1.8, THUNDER)),
    attack('Guadaña', 6, 290, cone(280, 0.75, 950, 2.8, { areaFx: 'slash' })),
    attack('Embestida', 8, 560, lineCharge(560, 110, 1000, 2.6)),
    attack('Terremoto', 12, 290, circle(260, 1700, 2.8, dustImpact(260))),
  ]],
  // E6-4 玩具工廠擴充頭目（原作無招式，採用 RO 冰雪／暴風主題並沿用 cast.ts 原語）
  ['hatii', [
    attack('Lanza de hielo', 7, 620, coldBoltBarrage),
    attack('Estallido glacial', 10, 280, frostDiverBurst),
    attack('Salto glacial', 9, 500, glacialLeap),
  ]],
  ['stormy_knight', [
    attack('Ventisca', 11, 700, stormGust),
    attack('Nova gélida', 9, 320, frostNova),
    attack('Corte vendaval', 7, 300, windCutter),
    attack('Carga de ventisca', 9, 560, galeCharge),
  ]],
  ['dancing_dragon', [
    attack('Danza del dragón', 9, 520, dragonDance),
    attack('Petardos', 10, 650, fallingCircles(8, 60, 1000, 180, 210, 1.5, undefined, {
      onImpact: (cast, area, i) => firecrackerImpact(cast, area, area.radius, i),
    })),
    attack('Aliento de fuego', 6, 270, blazeCone(260, 0.5, 900, 2)),
    attack('Coletazo', 11, 260, circle(240, 1200, 2, blazeImpact(240))),
    attack('Red de petardos', 15, 750, firecrackerGrid),
  ]],
  ['live_peach_tree', [
    attack('Raíces en estrella', 9, 650, starRoots),
    attack('Espiral de melocotones', 11, 650, peachSpiral),
    attack('Sombra del melocotonero', 16, 600, peachShade),
    attack('Bombardeo de melocotones', 12, 700, peachBombardment),
  ]],
  ['wanderer', [
    attack('Mil cortes', 9, 650, thousandCuts),
    { ...attack('Sombras errantes', 11, 650, wanderingShadows), fieldOnly: true },
    attack('Desenvaine', 13, 300, drawSword),
    attack('Cruz giratoria', 8, 650, spinningCross),
  ]],
  ['wooden_golem', [
    attack('Salto del tronco', 8, 900, logLeap),
    attack('Raíces que te siguen', 10, 900, trackingRoots),
    attack('Terremoto por cuadrantes', 13, 500, quadrantQuake),
    attack('Tronco rodante', 9, 850, rollingLog),
    { ...attack('Corteza espinosa', 18, 600, thornBark), fieldOnly: true },
  ]],
  ['rice_cake_boy', [
    attack('Mochitsuki', 10, 320, mochiPounding),
    attack('Mochi pegajoso', 11, 700, stickyMochi),
    attack('Lluvia de pasteles', 9, 650, fallingCircles(7, 62, 1000, 200, 200, 1.6,
      { sound: 'hammerfall', volume: 0.25, limit: 3 }, {
        onImpact: (cast, area) => cakeImpact(cast, area, area.radius),
      })),
    attack('Pase de mochi', 12, 900, mochiPass),
  ]],
  ['spring_rabbit', [
    attack('Saltos de primavera', 9, 650, springHops),
    { ...attack('Madriguera', 12, 700, excavation(3, 90, 900, 1.9, false)), fieldOnly: true },
    attack('Patada giratoria', 7, 260, circle(220, 900, 1.8, dustImpact(220))),
  ]],
  ['hyegun', [
    attack('Saltos del vampiro', 9, 520, repeat(4, 900, jump(80, 850, 1.7, DARK_SMOKE))),
    attack('Talismanes', 10, 650, fallingCircles(5, 66, 1000, 350, 150, 1.6, DARK_SMOKE)),
    attack('Abrazo de la muerte', 10, 220, circle(190, 1300, 2.4, DARK_SMOKE)),
    attack('Gran salto', 8, 480, jump(110, 1200, 2.4, DARK_SMOKE)),
  ]],
  ['moonlight', [
    attack('Fuego fatuo', 10, 650, emberRain(7, 66, 1100, 240, 190, 1.7, 2500, 600)),
    attack('Paso de la luna', 9, 650, shadowBlink(160, 1050, 2.4, blazeImpact(160))),
    attack('Danza lunar', 13, 650, repeat(3, 1100, shadowBlink(130, 900, 1.8, blazeImpact(130)))),
    attack('Abanico de llamas', 7, 280, blazeCone(280, 0.6, 1000, 2.4)),
    attack('Luna de fuego', 12, 260, circle(250, 1600, 2.7, blazeImpact(250))),
  ]],
  ['eddga', [
    attack('Zarpazo ígneo', 6, 260, blazeCone(240, 0.7, 900, 2.4)),
    attack('Embestida ardiente', 9, 560, lineCharge(560, 100, 1000, 2.4, 'fire', { durationMs: 3500, multiplier: 0.35 })),
    attack('Salto del tigre', 9, 480, jump(115, 1200, 2.6, blazeImpact(115))),
    attack('Rugido infernal', 12, 250, circle(245, 1600, 2.6, blazeImpact(245))),
    attack('Lluvia de brasas', 13, 700, emberRain(8, 72, 1300, 220, 220, 1.8, 3000)),
  ]],
]);

const upstreamAttacks = new Map<string, BossAttack[]>([
  ['orc_hero', [attack('battle.bossAttack.seismicSlash', 12, 650,
    fallingCircles(8, 72, 1100, 180, 220, 2, dustImpact(72)))]],
  ['baphomet', [attack('battle.bossAttack.teletransporte', 9, 520, shadowBlink(150, 1100, 2.4, DARK_SMOKE))]],
]);

for (const spec of MONSTER_SUMMON_SPECS) {
  const definitions = spec.minRules === 16 ? upstreamAttacks : catalog;
  const attacks = definitions.get(spec.bossId) ?? [];
  attacks.push({
    ...attack(spec.skillNameKey, spec.cooldownSec, spec.range, (cast) => {
      cast.attack();
      cast.summon(spec);
      return spec.castLockSec * 1000;
    }),
    summon: true,
    fieldStageId: spec.fieldStageId,
  });
  // 原作營地版把召喚排在三叉戟橫掃之前。
  if (spec.bossId === 'goblin_king') {
    const summon = attacks.pop()!;
    attacks.splice(4, 0, summon);
  }
  definitions.set(spec.bossId, attacks);
}

const koboldCombo = {
  ...attack('Asalto combinado', 16, 650, t3KoboldCombo),
  sharedCooldown: { id: 'kobold-combo', durationMs: 16_000 },
};
const tier3Attacks = new Map<string, BossAttack>([
  ['ghostring', { ...attack('Ecos del sepulcro', 15, 650, tombEcho), fieldStageId: 'pyramid' }],
  ['deviling', { ...attack('Alas de sombra', 15, 650, shadowWings), fieldStageId: 'pyramid' }],
  ['osiris', { ...attack('Anillos de la tumba', 16, 460, tombRings), fieldStageId: 'pyramid' }],
  ['gef_argiope', attack('Lluvia de arañitas', 15, 650, t3ArgiopeRain)],
  ['kobold_axe', koboldCombo], ['kobold_mace', koboldCombo], ['kobold_hammer', koboldCombo],
  ['kobold_leader', attack('Tajo del caudillo', 14, 700, t3LeaderSlash)],
  ['goblin_leader', attack('Carga goblin', 15, 700, goblinCharge)],
  ['goblin_king', attack('Rayos en cadena', 13, 700, lightningChain)],
  ['goblin_king_t', attack('Guardia real', 16, 2000, royalGuard)],
]);

const upstreamTier3Attacks = new Map<string, BossAttack>([
  ['orc_hero', attack('battle.bossAttack.orcFury', 14, 700, t3LeaderSlash)],
  ['baphomet', attack('battle.bossAttack.abyssLightning', 13, 700, chainLightning(5))],
]);

/** 依場次版本及強化首領詞條列出招式，保留舊版的冷卻索引。 */
export function bossAttackDefinitions(id: string, tier3 = false, rules = 0): readonly BossAttack[] {
  const base = catalog.get(id) ?? [];
  const additions = rules >= 16 ? upstreamAttacks.get(id) : undefined;
  const attacks = additions ? [...base, ...additions] : base;
  const extra = tier3 && (additions ? upstreamTier3Attacks : tier3Attacks).get(id);
  return extra ? [...attacks, { ...extra, tier3: true }] : attacks;
}

/** 深海異形進入後半階段時共用的觸手召喚規格。 */
export const krakenPhaseSummon: MonsterSummonSpec = {
  bossId: 'kraken', skillNameKey: 'battle.announcement.furyOfTheDeep', minionId: 'kraken_leg', count: 5,
  cooldownSec: 0, range: 0, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC,
};

// 原作 QF。階段依登記順序結算。
const phaseCatalog = new Map<string, readonly BossPhaseAttack[]>([
  ['kobold_leader', [
    { atHpRatio: 0.6, nameKey: 'battle.announcement.callToArms', run: leaderRally },
    { atHpRatio: 0.3, nameKey: 'battle.announcement.leaderSDuel', run: leaderDuel, haste: 0.6 },
  ]],
  ['live_peach_tree', [{ atHpRatio: 0.5, nameKey: 'battle.announcement.fullBloom', run: peachBloom, haste: 0.6 }]],
  ['wanderer', [{ atHpRatio: 0.5, nameKey: 'battle.announcement.wanderingSpirit', run: wanderingSpirit, haste: 0.6 }]],
  ['wooden_golem', [{ atHpRatio: 0.5, nameKey: 'battle.announcement.fallingForest', run: fallenForest, haste: 0.6 }]],
  ['bacsojin', [
    { atHpRatio: 0.66, nameKey: 'battle.announcement.lakeWhirlpool', run: lakeVortex },
    { atHpRatio: 0.33, nameKey: 'battle.announcement.lakeFlood', run: floodingLake, haste: 0.6 },
  ]],
  ['dark_snake_lord', [
    { atHpRatio: 0.66, nameKey: 'battle.announcement.inkFrame', run: inkFrame },
    { atHpRatio: 0.33, nameKey: 'battle.announcement.masterpiece', run: masterpiece, haste: 0.6 },
    { atHpRatio: 0.1, nameKey: 'battle.announcement.finalStroke', run: lastStroke },
  ]],
  ['kraken', [{
    atHpRatio: 0.5,
    nameKey: krakenPhaseSummon.skillNameKey,
    run: (cast) => {
      cast.attack();
      cast.summon(krakenPhaseSummon);
      return krakenPhaseSummon.castLockSec * 1000;
    },
  }]],
]);

const moonlightFieldPhases: readonly BossPhaseAttack[] = [
  { atHpRatio: 0.66, nameKey: 'battle.announcement.moonBell', run: (cast) => cast.moonBell(9000, false) },
  { atHpRatio: 0.33, nameKey: 'battle.announcement.sealedBell', run: (cast) => cast.moonBell(23000, true) },
];
const moonlightTowerPhases: readonly BossPhaseAttack[] = [
  { atHpRatio: 0.5, nameKey: 'battle.announcement.moonBell', run: (cast) => cast.moonBell(10000, false) },
];

export function bossPhaseDefinitions(id: string, endless = false): readonly BossPhaseAttack[] {
  if (id === 'moonlight') return endless ? moonlightTowerPhases : moonlightFieldPhases;
  return phaseCatalog.get(id) ?? [];
}
