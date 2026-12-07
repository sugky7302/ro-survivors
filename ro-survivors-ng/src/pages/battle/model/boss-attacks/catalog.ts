import { MONSTER_SUMMON_SPECS, type MonsterSummonSpec } from '@entities/monster';
import type { BattleBossArea, BattleBossAreaFx } from '../battle-state';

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
  effect(point: Point, radius: number, impact: Impact): void;
  bubble(from: Point, to: Point, radius: number, durationMs: number): void;
  summon(spec: MonsterSummonSpec): void;
}

type Factory = (cast: BossCast) => number;

export interface BossAttack {
  readonly nameKey: string;
  readonly cooldownMs: number;
  readonly range: number;
  readonly run: Factory;
  readonly summon?: boolean;
}

const DUST = { fx: 'str_dust', sound: 'hammerfall', volume: 0.4, limit: 3 } satisfies Impact;
const WATER = { fx: 'str_waterhit', sound: 'water_spray', volume: 0.4, limit: 3 } satisfies Impact;
const HOLY = { fx: 'str_holyhit', sound: 'magnus', volume: 0.3, limit: 3 } satisfies Impact;
const JELLY = { fx: 'fx_smoke', sound: 'water_spray', volume: 0.3, limit: 3 } satisfies Impact;
const SOUND = { areaFx: 'sound', sound: 'mc_loud', volume: 0.4, limit: 2 } satisfies AreaImpact;
const WAVE = {
  areaFx: 'wave', sound: 'waves', volume: 0.45, limit: 2, shake: { durationMs: 250, magnitude: 4 },
} satisfies AreaImpact;

function dustImpact(radius: number): Impact {
  return { ...DUST, shake: { durationMs: 200, magnitude: Math.min(7, 2 + radius / 40) } };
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

function lineCharge(length: number, width: number, windupMs: number, damage: number): Factory {
  return (cast) => {
    const origin = cast.origin();
    const aim = cast.aim();
    const angle = Math.atan2(aim.y - origin.y, aim.x - origin.x);
    const travelMs = 280;
    const destination = { x: origin.x + Math.cos(angle) * length, y: origin.y + Math.sin(angle) * length };
    cast.face(aim);
    cast.warn({ kind: 'line', ...origin, angle, radius: length, width }, windupMs, damage, undefined, () => {
      cast.attack();
      cast.move(origin, destination, 0, travelMs, 'dash');
      const count = Math.max(2, Math.round(length / (width * 1.6)));
      for (let i = 0; i < count; i++) {
        const dust = i === 0 ? dustImpact(width / 2) : { fx: DUST.fx };
        cast.at((i + 0.5) / count * travelMs, () => cast.effect(cast.origin(), width / 2, dust));
      }
    });
    return windupMs + travelMs + 200;
  };
}

function fallingCircles(
  count: number, radius: number, windupMs: number, intervalMs: number,
  spread: number, damage: number, impact: Impact,
): Factory {
  return (cast) => {
    cast.attack();
    for (let i = 0; i < count; i++) {
      cast.at(i * intervalMs, () => {
        const aim = cast.aim();
        const angle = cast.rng() * Math.PI * 2;
        const offset = i === 0 ? 0 : cast.rng() * spread;
        cast.warn({
          kind: 'circle',
          x: aim.x + Math.cos(angle) * offset,
          y: aim.y + Math.sin(angle) * offset,
          radius,
        }, windupMs, damage, impact);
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
