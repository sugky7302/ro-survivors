/** 素質軟上限起點與曲線係數，來源：soul_linker `bw=50, yw=10`, `P0(t)` */
export const STAT_SOFTCAP_START = 50;
export const STAT_SOFTCAP_CURVE = 10;

/** 攻擊力倍率基準分母與職階係數，來源：soul_linker `uU=15.46, mU={1:.045,2:.045,3:1}, hU={1:2,2:2,3:2}, pU=1.25` */
export const POWER_CURVE_DIVISOR = 15.46;
export const POWER_CURVE_RANK_COEFF: Readonly<Record<number, number>> = { 1: 0.045, 2: 0.045, 3: 1 };
export const POWER_CURVE_RANK_EXP: Readonly<Record<number, number>> = { 1: 2, 2: 2, 3: 2 };
export const POWER_CURVE_RANK_JUMP = 1.25;

export const AGI_FLEE_PER_POINT = 0.002; // jP
export const LUK_CRIT_PER_POINT = 0.003; // tU
export const LUK_FLEE_PER_POINT = AGI_FLEE_PER_POINT / 2; // oU = 0.001
export const DEX_DOUBLE_PER_POINT = 0.001; // IP
export const LUK_DOUBLE_PER_POINT = DEX_DOUBLE_PER_POINT / 2; // sU = 0.0005
export const VIT_HP_PCT_PER_POINT = 0.02; // _U
export const VIT_REGEN_PER_POINT = 0.1; // xU
export const VIT_POTION_MULT_PER_POINT = 0.02; // SU
export const INT_POISON_MULT_PER_POINT = 0.02; // bU

/** 基礎戰鬥起始屬性預設值，來源：soul_linker `bJ(t)` */
export const BASE_PICKUP_RADIUS = 130;
export const BASE_CRIT_CHANCE = 0.03;
export const BASE_CRIT_MULT = 1.6;

/** 屬性上下限，來源：main `K5` / `recomputeStats` */
export const MAX_DAMAGE_REDUCTION = 0.6;
export const MAX_TOTAL_COMBAT_REDUCTION = 0.75; // hurtPlayer `Math.min(Math.max(.75, brace), ...)`
export const MAX_FLEE_CHANCE = 0.5;
export const MAX_CHEST_DISCOUNT = 0.6;
export const MIN_PLAYER_MAX_HP = 30;
export const BERSERK_HP_MULT = 0.4; // MJ `t.berserk>0&&(t.maxHp*=.4)`
export const LOW_HP_THRESHOLD = 0.4; // lowHp `hp < maxHp * .4`

/** 局內屬性遞減曲線（[膝點, 漸近上限]），來源：soul_linker `Ap, pd, BP, wU` */
export const DIMINISH_SKILL_MODS: Readonly<Record<'dmg' | 'poison' | 'cd', readonly [number, number]>> = {
  dmg: [2, 4],
  poison: [2, 4],
  cd: [0.5, 1.2],
};
export const DIMINISH_PASSIVE_STATS: Readonly<
  Record<'damageMult' | 'critMult' | 'haste' | 'expMult' | 'maxHp', readonly [number, number]>
> = {
  damageMult: [2, 4],
  critMult: [2, 4],
  haste: [0.8, 1.7],
  expMult: [0.5, 2],
  maxHp: [1, 3],
};
export const DIMINISH_AREA_RUN: readonly [number, number] = [0.7, 2]; // BP
export const DIMINISH_REACH_SPEED_CAP = 2; // wU

export const DAMAGE_VARIANCE_MIN = 0.9;
export const DAMAGE_VARIANCE_SPAN = 0.2;

export const EXP_OVERLEVEL_BASE = 0.5;
export const EXP_OVERLEVEL_MIN = 0.01;

/** 素質超過 50 點後的平方根軟上限（soul_linker `P0`） */
export function effectivePrimaryStat(stat: number): number {
  const excess = stat - STAT_SOFTCAP_START;
  if (excess <= 0) return stat;
  return STAT_SOFTCAP_START + 2 * STAT_SOFTCAP_CURVE * (Math.sqrt(1 + excess / STAT_SOFTCAP_CURVE) - 1);
}

/** 攻擊力／魔攻威力曲線（soul_linker `xr(atk, rank, k)`） */
export function powerCurve(atk: number, rank = 1, jobScale = 1): number {
  const ratio = Math.max(0, atk) / POWER_CURVE_DIVISOR;
  const coeff = POWER_CURVE_RANK_COEFF[rank] ?? 0.045;
  const exp = POWER_CURVE_RANK_EXP[rank] ?? 2;
  const value = 1 + ratio ** exp * coeff * jobScale;
  if (rank > 1) {
    return Math.max(value, POWER_CURVE_RANK_JUMP * powerCurve(atk, rank - 1, jobScale));
  }
  return value;
}

/** 遞減曲線（soul_linker `li(v, [knee, cap])`） */
export function diminishCurve(value: number, curve: readonly [number, number]): number {
  const excess = value - curve[0];
  if (excess <= 0) return value;
  return curve[0] + excess / (1 + excess / (curve[1] - curve[0]));
}

/** 角色等級壓制怪物等級的 Base EXP 懲罰倍率（soul_linker `GQ` / main `eb`） */
export function levelDiffExpPenalty(charLevel: number, monsterLevel: number): number {
  const diff = charLevel - monsterLevel;
  if (diff <= 0) return 1;
  return Math.max(EXP_OVERLEVEL_MIN, EXP_OVERLEVEL_BASE ** diff);
}

/** 護甲已扣除後，依序套用減傷、DEF 與卡片倍率，最後才取整。 */
export function landedDamage(afterArmor: number, reduction: number, defReduction: number, cardMultiplier = 1): number {
  return Math.max(1, Math.round(afterArmor * (1 - reduction) * (1 - defReduction) * cardMultiplier));
}

/** 普攻先移除轉職倍率，再套用技能指數。轉職倍率不受指數遞減影響。 */
export function scaledBasicPower(power: number, promotion: number, exponent: number): number {
  return (power / promotion) ** Math.min(1, exponent) * promotion;
}
