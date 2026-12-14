import type { CharacterStats } from '../character.types';
import { AGI_FLEE_PER_POINT, MAX_FLEE_CHANCE, MIN_PLAYER_MAX_HP, powerCurve } from '../../combat/formulas';
import { expeditionStats } from './expedition-stats';

/** 保存素質換算前的加成。圖鑑只提供武器與素質，戰鬥另傳入已累計的效果。 */
interface PrimaryBonuses {
  readonly maxHp?: number;
  readonly def?: number;
  readonly haste?: number;
  readonly flee?: number;
  readonly regen?: number;
  readonly potionMult?: number;
  readonly doubleChance?: number;
  readonly critChance?: number;
}

/** 依基本等級和最終六素質計算面板。裝備白字在加成前傳入。 */
export function derivePrimaryStats(
  stats: CharacterStats, gearAtk: number, gearMatk: number, rank: 1 | 2, bonuses: PrimaryBonuses = {}, level = 1,
) {
  const result = expeditionStats({
    level, hpAtLevelOne: bonuses.maxHp ?? 0, atk: gearAtk, matk: gearMatk, def: bonuses.def ?? 0, mdef: 0,
    regen: bonuses.regen ?? 0, potionBonus: (bonuses.potionMult ?? 1) - 1, stats,
  }, []);
  const { meleeAtk, rangedAtk, matk } = result;
  return {
    ...result,
    powerMelee: powerCurve(meleeAtk, rank),
    powerRanged: powerCurve(rangedAtk, rank),
    powerMagic: powerCurve(matk, rank),
    powerHybrid: powerCurve(rangedAtk + matk, rank),
    critChance: (bonuses.critChance ?? 0) + result.critBonus,
    flee: Math.min(MAX_FLEE_CHANCE, Math.max(0,
      (bonuses.flee ?? 0) + AGI_FLEE_PER_POINT * result.fleePoints + result.perfectFlee / 100)),
    doubleCast: bonuses.doubleChance ?? 0,
    haste: bonuses.haste ?? 0,
  };
}

/** 所有生命加成結算後才取整，避免低等角色的百分比加成提前進位。 */
export function finalMaxHp(value: number): number {
  return Math.max(MIN_PLAYER_MAX_HP, Math.round(value));
}
