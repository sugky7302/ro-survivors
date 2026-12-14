import type { CharacterStats } from '../character.types';
import { AGI_HASTE_PER_POINT } from '../../combat/combat.constants';
import {
  AGI_FLEE_PER_POINT, DEX_DOUBLE_PER_POINT, LUK_CRIT_PER_POINT, LUK_DOUBLE_PER_POINT,
  LUK_FLEE_PER_POINT, MAX_FLEE_CHANCE, MIN_PLAYER_MAX_HP, VIT_HP_PCT_PER_POINT,
  VIT_POTION_MULT_PER_POINT, VIT_REGEN_PER_POINT, effectivePrimaryStat, powerCurve,
} from '../../combat/formulas';

/** 保存素質換算前的加成。圖鑑只提供武器與素質，戰鬥另傳入已累計的效果。 */
interface PrimaryBonuses {
  readonly haste?: number;
  readonly flee?: number;
  readonly regen?: number;
  readonly potionMult?: number;
  readonly doubleChance?: number;
  readonly critChance?: number;
}

/** 只對攻擊用的素質套用軟上限。其餘屬性沿用原值，保留加成順序與浮點精度。 */
export function derivePrimaryStats(
  stats: CharacterStats, gearAtk: number, gearMatk: number, rank: 1 | 2, bonuses: PrimaryBonuses = {}, attributeMultiplier = 1,
) {
  const str = effectivePrimaryStat(stats.str);
  const meleeAtk = gearAtk + 3 * str * attributeMultiplier;
  const rangedAtk = gearAtk + (str + 3 * effectivePrimaryStat(stats.dex)) * attributeMultiplier;
  const matk = gearMatk + 3 * effectivePrimaryStat(stats.int) * attributeMultiplier;
  return {
    meleeAtk, rangedAtk, matk,
    powerMelee: powerCurve(meleeAtk, rank),
    powerRanged: powerCurve(rangedAtk, rank),
    powerMagic: powerCurve(matk, rank),
    powerHybrid: powerCurve(rangedAtk + matk, rank),
    maxHpBonus: VIT_HP_PCT_PER_POINT * stats.vit,
    regen: (bonuses.regen ?? 0) + VIT_REGEN_PER_POINT * stats.vit,
    potionMult: (bonuses.potionMult ?? 1) + VIT_POTION_MULT_PER_POINT * stats.vit,
    critChance: (bonuses.critChance ?? 0) + LUK_CRIT_PER_POINT * stats.luk,
    flee: Math.min(MAX_FLEE_CHANCE, Math.max(0,
      (bonuses.flee ?? 0) + AGI_FLEE_PER_POINT * stats.agi + LUK_FLEE_PER_POINT * stats.luk)),
    doubleCast: (bonuses.doubleChance ?? 0) + DEX_DOUBLE_PER_POINT * stats.dex + LUK_DOUBLE_PER_POINT * stats.luk,
    haste: (bonuses.haste ?? 0) + AGI_HASTE_PER_POINT * stats.agi,
  };
}

/** 所有生命加成結算後才取整，避免低等角色的百分比加成提前進位。 */
export function finalMaxHp(value: number): number {
  return Math.max(MIN_PLAYER_MAX_HP, Math.round(value));
}
