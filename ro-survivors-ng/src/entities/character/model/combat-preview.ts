import { castTimeSeconds, hasteFactor } from './cast-time';
import { AGI_HASTE_PER_POINT, RUN_LEVEL_DAMAGE_PER_LEVEL } from './combat-constants';
import type { CharacterStats } from './character.types';

// soul_linker-JI7_ZzFw.js 的 P0、xr、MJ 與 main-B5fPZH1M.js 的 jv、L9。
export const POWER_CURVE_DIVISOR = 15.46;
export const POWER_CURVE_COEFFICIENT = 0.045;
export const POWER_CURVE_PROMOTION = 1.25;
export const BASE_CRITICAL_CHANCE = 0.03;
export const BASE_CRITICAL_MULTIPLIER = 1.6;
export const LUK_CRITICAL_PER_POINT = 0.003;
export const DEX_DOUBLE_CAST_PER_POINT = 0.001;
export const LUK_DOUBLE_CAST_PER_POINT = 0.0005;
export const MAX_FLEE_CHANCE = 0.5;
export const MAX_DAMAGE_REDUCTION = 0.6;
export const MAX_CHEST_DISCOUNT = 0.6;
export const OVERLEVEL_EXP_FACTOR = 0.5;
export const OVERLEVEL_EXP_MIN = 0.01;
export const CAST_EXAMPLE_SECONDS = { single: 2, area: 5 } as const;

export const DIMINISH_SKILL_MODS = {
  damage: [2, 4],
  poison: [2, 4],
  cooldown: [0.5, 1.2],
} as const;
export const DIMINISH_PASSIVE_STATS = {
  damage: [2, 4],
  critical: [2, 4],
  haste: [0.8, 1.7],
  exp: [0.5, 2],
  hp: [1, 3],
} as const;
export const AREA_CURVE = [0.7, 2] as const;
export const REACH_SPEED_CAP = 2;

export function effectivePrimaryStat(stat: number): number {
  const start = 50;
  const curve = 10;
  const excess = stat - start;
  return excess <= 0 ? stat : start + 2 * curve * (Math.sqrt(1 + excess / curve) - 1);
}

export function combatPower(attack: number, rank: 1 | 2): number {
  const firstJob = 1 + POWER_CURVE_COEFFICIENT * (Math.max(0, attack) / POWER_CURVE_DIVISOR) ** 2;
  return rank === 2 ? firstJob * POWER_CURVE_PROMOTION : firstJob;
}

export function basicAttackPower(attack: number, rank: 1 | 2): number {
  const base = combatPower(attack, 1);
  return Math.sqrt(base) * combatPower(attack, rank) / base;
}

export function primaryCombatPreview(stats: CharacterStats, gearAtk: number, gearMatk: number, rank: 1 | 2, baseHp: number) {
  const str = effectivePrimaryStat(stats.str);
  const dex = effectivePrimaryStat(stats.dex);
  const int = effectivePrimaryStat(stats.int);
  const meleeAtk = gearAtk + 3 * str;
  const rangedAtk = gearAtk + str + 3 * dex;
  const matk = gearMatk + 3 * int;
  const maxHpBonus = 0.02 * stats.vit;
  const haste = AGI_HASTE_PER_POINT * stats.agi;
  return {
    meleeAtk, rangedAtk, matk,
    powerMelee: combatPower(meleeAtk, rank),
    powerRanged: combatPower(rangedAtk, rank),
    powerMagic: combatPower(matk, rank),
    powerHybrid: combatPower(rangedAtk + matk, rank),
    basicMeleePower: basicAttackPower(meleeAtk, rank),
    maxHp: Math.max(30, Math.round(baseHp * (1 + maxHpBonus))),
    maxHpBonus,
    regen: 0.1 * stats.vit,
    potionMult: 1 + 0.02 * stats.vit,
    critChance: BASE_CRITICAL_CHANCE + LUK_CRITICAL_PER_POINT * stats.luk,
    flee: Math.min(MAX_FLEE_CHANCE, 0.002 * stats.agi + 0.001 * stats.luk),
    doubleCast: DEX_DOUBLE_CAST_PER_POINT * stats.dex + LUK_DOUBLE_CAST_PER_POINT * stats.luk,
    haste,
    cooldownReduction: 1 - hasteFactor(haste),
    singleCastSec: castTimeSeconds(CAST_EXAMPLE_SECONDS.single, 'single', stats.dex, 0),
    areaCastSec: castTimeSeconds(CAST_EXAMPLE_SECONDS.area, 'area', stats.dex, 0),
  };
}

/** main 的命中計算機與戰鬥傷害浮動。 */
export function estimatePlayerHit(base: number, power: number, upgrades: number, bonus: number, level: number) {
  const damage = base * power * (1 + upgrades) * (1 + bonus) * (1 + RUN_LEVEL_DAMAGE_PER_LEVEL * (level - 1));
  return {
    low: damage * 0.9,
    high: damage * 1.1,
    critLow: damage * 0.9 * BASE_CRITICAL_MULTIPLIER,
    critHigh: damage * 1.1 * BASE_CRITICAL_MULTIPLIER,
  };
}

/** main 的存活計算機：護甲、減傷與 DEF 各自生效，迴避只改變期望值。 */
export function estimateIncomingHit(hit: number, armor: number, reduction: number, defReduction: number, flee: number) {
  const landed = Math.max(1, Math.round((hit - armor) * (1 - reduction) * (1 - defReduction)));
  const average = landed * (1 - flee);
  return { landed, average, avoided: 1 - average / hit };
}

export function diminishCombatBonus(value: number, [threshold, ceiling]: readonly [number, number]): number {
  const excess = value - threshold;
  return excess <= 0 ? value : threshold + excess / (1 + excess / (ceiling - threshold));
}

/** main 的 EXP 曲線，每個超等級減半，最低 1%。 */
export function overlevelExpMultiplier(characterLevel: number, monsterLevel: number): number {
  const difference = Math.max(0, characterLevel - monsterLevel);
  return Math.max(OVERLEVEL_EXP_MIN, OVERLEVEL_EXP_FACTOR ** difference);
}
