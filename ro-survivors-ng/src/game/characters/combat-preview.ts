import { castTimeSeconds, hasteFactor } from '../combat/cast-time';
import { RUN_LEVEL_DAMAGE_PER_LEVEL } from '../combat/combat.constants';
import type { CharacterStats } from './character.types';

import { derivePrimaryStats, finalMaxHp } from './stats/primary-stats';
import {
  BASE_CRIT_CHANCE, BASE_CRIT_MULT, DAMAGE_VARIANCE_MIN, DAMAGE_VARIANCE_SPAN,
  DIMINISH_PASSIVE_STATS as passive, DIMINISH_SKILL_MODS as skill,
  POWER_CURVE_RANK_COEFF, landedDamage, powerCurve, scaledBasicPower,
} from '../combat/formulas';

export {
  POWER_CURVE_DIVISOR, POWER_CURVE_RANK_JUMP as POWER_CURVE_PROMOTION,
  BASE_CRIT_CHANCE as BASE_CRITICAL_CHANCE, BASE_CRIT_MULT as BASE_CRITICAL_MULTIPLIER,
  LUK_CRIT_PER_POINT as LUK_CRITICAL_PER_POINT, DEX_DOUBLE_PER_POINT as DEX_DOUBLE_CAST_PER_POINT,
  LUK_DOUBLE_PER_POINT as LUK_DOUBLE_CAST_PER_POINT, MAX_FLEE_CHANCE, MAX_DAMAGE_REDUCTION, MAX_CHEST_DISCOUNT,
  EXP_OVERLEVEL_BASE as OVERLEVEL_EXP_FACTOR, EXP_OVERLEVEL_MIN as OVERLEVEL_EXP_MIN,
  DIMINISH_AREA_RUN as AREA_CURVE, DIMINISH_REACH_SPEED_CAP as REACH_SPEED_CAP,
  diminishCurve as diminishCombatBonus, levelDiffExpPenalty as overlevelExpMultiplier, effectivePrimaryStat,
} from '../combat/formulas';
export const POWER_CURVE_COEFFICIENT = POWER_CURVE_RANK_COEFF[1];
export const CAST_EXAMPLE_SECONDS = { single: 2, area: 5 } as const;
export const DIMINISH_SKILL_MODS = { damage: skill.dmg, poison: skill.poison, cooldown: skill.cd } as const;
export const DIMINISH_PASSIVE_STATS = {
  damage: passive.damageMult, critical: passive.critMult, haste: passive.haste, exp: passive.expMult, hp: passive.maxHp,
} as const;

/** 圖鑑只提供一轉和二轉的基礎威力，不含技能專屬的職業修正。 */
export function combatPower(attack: number, rank: 1 | 2): number {
  return powerCurve(attack, rank);
}

/** 普攻對一轉威力取平方根，保留二轉相對加成。 */
export function basicAttackPower(attack: number, rank: 1 | 2): number {
  const power = combatPower(attack, rank);
  return scaledBasicPower(power, power / combatPower(attack, 1), 0.5);
}

/** 依基礎素質、裝備及轉職階段計算角色面板的戰鬥預覽。 */
export function primaryCombatPreview(stats: CharacterStats, gearAtk: number, gearMatk: number, rank: 1 | 2, baseHp: number) {
  const primary = derivePrimaryStats(stats, gearAtk, gearMatk, rank, { critChance: BASE_CRIT_CHANCE });
  return {
    ...primary,
    basicMeleePower: basicAttackPower(primary.meleeAtk, rank),
    maxHp: finalMaxHp(baseHp * (1 + primary.maxHpBonus)),
    cooldownReduction: 1 - hasteFactor(primary.haste),
    singleCastSec: castTimeSeconds(CAST_EXAMPLE_SECONDS.single, 'single', stats.dex, 0),
    areaCastSec: castTimeSeconds(CAST_EXAMPLE_SECONDS.area, 'area', stats.dex, 0),
  };
}

/** main 的命中計算機與戰鬥傷害浮動。 */
export function estimatePlayerHit(base: number, power: number, upgrades: number, bonus: number, level: number) {
  const damage = base * power * (1 + upgrades) * (1 + bonus) * (1 + RUN_LEVEL_DAMAGE_PER_LEVEL * (level - 1));
  return {
    low: damage * DAMAGE_VARIANCE_MIN,
    high: damage * (DAMAGE_VARIANCE_MIN + DAMAGE_VARIANCE_SPAN),
    critLow: damage * DAMAGE_VARIANCE_MIN * BASE_CRIT_MULT,
    critHigh: damage * (DAMAGE_VARIANCE_MIN + DAMAGE_VARIANCE_SPAN) * BASE_CRIT_MULT,
  };
}

/** main 的存活計算機：護甲、減傷與 DEF 各自生效，迴避只改變期望值。 */
export function estimateIncomingHit(hit: number, armor: number, reduction: number, defReduction: number, flee: number) {
  const landed = landedDamage(hit - armor, reduction, defReduction);
  const average = landed * (1 - flee);
  return { landed, average, avoided: 1 - average / hit };
}
