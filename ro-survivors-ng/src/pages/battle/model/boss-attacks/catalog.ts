import { MONSTER_SUMMON_SPECS, type MonsterSummonSpec } from '@entities/monster';
import type { BattleBossArea, BattleBossAreaFx, BattleBossZone } from '../battle-state';

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Impact {
  readonly fx?: string;
  readonly sound?: string;
  readonly volume?: number;
  readonly limit?: number;
  readonly shake?: { readonly durationMs: number; readonly magnitude: number };
}

interface AreaImpact extends Impact {
  readonly areaFx?: BattleBossAreaFx;
}

export interface BossCast {
  readonly rng: () => number;
  origin(): Point;
  aim(): Point;
  face(point: Point): void;
  attack(): void;
  at(delayMs: number, action: () => void): void;
  warn(area: BattleBossArea, windupMs: number, multiplier: number, impact?: AreaImpact, onImpact?: () => void): void;
  move(from: Point, to: Point, delayMs: number, durationMs: number, kind: 'jump' | 'dash'): void;
  fade(from: number, to: number, durationMs: number): void;
  blinkNearTarget(minRadius: number, maxRadius: number, attempts: number): Point;
  burrow(durationMs: number, sinkMs: number): void;
  surface(point: Point, sinkMs?: number): void;
  guard(durationMs: number, reduction: number): void;
  effect(point: Point, radius: number, impact: Impact): void;
  areaEffect(area: BattleBossArea, style: BattleBossAreaFx): void;
  persist(area: CircleArea, durationMs: number, intervalMs: number, damage: number, style: BattleBossZone['style']): void;
  bubble(from: Point, to: Point, radius: number, durationMs: number): void;
  summon(spec: MonsterSummonSpec): void;
}

type Factory = (cast: BossCast) => number;
type CircleArea = Extract<BattleBossArea, { kind: 'circle' }>;

export interface BossAttack {
  readonly nameKey: string;
  readonly cooldownMs: number;
  readonly range: number;
  readonly run: Factory;
  readonly summon?: boolean;
  readonly fieldOnly?: boolean;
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

function dustImpact(radius: number): Impact {
  return { ...DUST, shake: { durationMs: 200, magnitude: Math.min(7, 2 + radius / 40) } };
}

function goldBurst(cast: BossCast, point: Point, radius: number, audible = true): void {
  cast.areaEffect({ kind: 'circle', ...point, radius }, 'gold');
  if (audible) {
    cast.effect(point, radius, {
      sound: 'ef_coin', volume: 0.4, limit: 4,
      shake: { durationMs: 200, magnitude: Math.min(6, 2 + radius / 50) },
    });
  }
}

// 原作 qf 取每個 sprite 的 attack 動作中第一個音效。
export const BOSS_CAST_SOUNDS: ReadonlyMap<string, string> = new Map([
  ['eclipse', 'lunatic_attack'],
  ['mastering', 'poring_attack'],
  ['dragon_fly', 'chocho_attack'],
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
  ['live_peach_tree', 'live_peach_tree_stand'],
  ['eddga', 'eddga_attack'],
  ['kobold_mace', 'kobold_attack'],
  ['kobold_leader', 'kobold_attack'],
  ['goblin_king', 'goblin_king_attack'],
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

function jump(radius: number, windupMs: number, damage: number, impact: Impact): Factory {
  return (cast) => {
    const landing = cast.aim();
    const flightMs = Math.min(420, windupMs * 0.45);
    cast.face(landing);
    cast.move(cast.origin(), landing, windupMs - flightMs, flightMs, 'jump');
    cast.warn({ kind: 'circle', ...landing, radius }, windupMs, damage, impact, () => cast.attack());
    return windupMs + 300;
  };
}

function lineCharge(length: number, width: number, windupMs: number, damage: number, material: 'dust' | 'gold' = 'dust'): Factory {
  return (cast) => {
    const origin = cast.origin();
    const aim = cast.aim();
    const angle = Math.atan2(aim.y - origin.y, aim.x - origin.x);
    const travelMs = 280;
    const destination = { x: origin.x + Math.cos(angle) * length, y: origin.y + Math.sin(angle) * length };
    cast.face(aim);
    const area = { kind: 'line', ...origin, angle, radius: length, width } as const;
    cast.warn(area, windupMs, damage, undefined, () => {
      cast.attack();
      cast.move(origin, destination, 0, travelMs, 'dash');
      if (material === 'gold') cast.areaEffect(area, 'gold_dash');
      const count = Math.max(2, Math.round(length / (width * 1.6)));
      for (let i = 0; i < count; i++) {
        cast.at((i + 0.5) / count * travelMs, () => {
          if (material === 'gold') {
            goldBurst(cast, cast.origin(), width / 2, i === 0);
          } else {
            cast.effect(cast.origin(), width / 2, i === 0 ? dustImpact(width / 2) : { fx: DUST.fx });
          }
        });
      }
    });
    return windupMs + travelMs + 200;
  };
}

function fallingCircles(
  count: number, radius: number, windupMs: number, intervalMs: number,
  spread: number, damage: number, impact?: AreaImpact,
  onImpact?: (cast: BossCast, area: CircleArea, index: number) => void,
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
        cast.warn(area, windupMs, damage, impact, onImpact && (() => onImpact(cast, area, i)));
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
function shadowBlink(radius: number, windupMs: number, damage: number): Factory {
  return (cast) => {
    const fadeMs = 320;
    cast.areaEffect({ kind: 'circle', ...cast.origin(), radius: 45 }, 'shadow_smoke');
    cast.fade(1, 0, fadeMs);
    cast.at(fadeMs, () => {
      const point = cast.blinkNearTarget(55, 85, 12);
      cast.face(cast.aim());
      cast.fade(0, 1, 150);
      cast.areaEffect({ kind: 'circle', ...point, radius: 45 }, 'shadow_smoke');
      cast.warn({ kind: 'circle', ...point, radius }, windupMs, damage, DARK, () => cast.attack());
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

const sewerPlague = fallingCircles(4, 75, 1000, 350, 160, 1.4, undefined, (cast, area, index) => {
  cast.areaEffect(area, 'wave');
  if (index === 0) cast.effect(area, area.radius, { sound: WATER.sound, volume: WATER.volume, limit: WATER.limit });
  cast.persist(area, 6000, 500, 0.3, 'poison');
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

// 原作 Ec。每隻頭目依原作順序登記招式。
const catalog = new Map<string, BossAttack[]>([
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
  ['dragon_fly', [
    attack('Picado', 9, 480, repeat(3, 850, lineCharge(400, 70, 750, 1.6))),
    attack('Zumbido', 10, 200, circle(175, 1300, 2.1, SOUND)),
    attack('Aguijonazo', 7, 280, cone(260, 0.45, 850, 1.9, { areaFx: 'slash' })),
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
    attack('Peste de cloaca', 9, 650, sewerPlague),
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
]);

for (const spec of MONSTER_SUMMON_SPECS) {
  const attacks = catalog.get(spec.bossId) ?? [];
  attacks.push({
    ...attack(spec.skillNameKey, spec.cooldownSec, spec.range, (cast) => {
      cast.attack();
      cast.summon(spec);
      return spec.castLockSec * 1000;
    }),
    summon: true,
  });
  catalog.set(spec.bossId, attacks);
}

export function bossAttackDefinitions(id: string): readonly BossAttack[] {
  return catalog.get(id) ?? [];
}
