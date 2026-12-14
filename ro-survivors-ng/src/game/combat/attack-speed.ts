import type { ActiveSkillSpec } from '../skills';
import { hasteFactor } from './cast-time';
import { basicAttackBonus, basicAttackOverflow } from './combat-overflow';

/** 臨時加速用百分點表示，普攻速率則是獨立倍率。 */
interface AttackSpeedBuffs {
  readonly haste: number;
  readonly adrenaline: number;
  readonly basicAttackRate?: number;
}

/** 取保留小數及未受下限影響的冷卻，供自然普攻判定溢出。 */
export function rawSkillCooldownMs(
  spec: Pick<ActiveSkillSpec, 'cdBase'>,
  stats: { readonly haste: number },
  buffs: AttackSpeedBuffs,
  cdBonus: number,
): number {
  const totalHaste = stats.haste + cdBonus + buffs.haste / 100 + buffs.adrenaline / 100;
  return 1000 * (spec.cdBase * hasteFactor(totalHaste));
}

/**
 * 以指定數值計算一次自然普攻的間隔與溢出。
 *
 * 角色資訊的 ASPD 分項需要「角色自帶／裝備」兩個階段的間隔，
 * 這裡提供同一支公式，保證畫面與戰鬥使用相同的換算。
 */
export function basicAttackOverflowForStats(
  spec: Pick<ActiveSkillSpec, 'cdBase'>,
  stats: { readonly haste: number; readonly flatAspd?: number },
  buffs: AttackSpeedBuffs,
  cdBonus: number,
  includeTemporaryRate = true,
): ReturnType<typeof basicAttackOverflow> {
  const rate = includeTemporaryRate ? buffs.basicAttackRate ?? 1 : 1;
  const raw = rawSkillCooldownMs(spec, stats, buffs, cdBonus) / rate;
  if (!stats.flatAspd) return basicAttackOverflow(raw);
  // 固定 ASPD 最後加入。先保留未封頂值，讓 192 + 2 的溢出只增加 12% 普攻傷害。
  const interval = raw - 20 * stats.flatAspd;
  return { ...basicAttackOverflow(Math.max(1, interval)), damageMultiplier: 1 + basicAttackBonus(200 - interval / 20) };
}

/** 顯示用 ASPD 上限。 */
export const ASPD_MAX = 193;

/** 由普攻間隔換算顯示用 ASPD：四捨五入成整數，夾在 0 與上限之間。 */
export function aspdFromIntervalMs(intervalMs: number): number {
  if (!Number.isFinite(intervalMs) || intervalMs <= 0) return ASPD_MAX;
  return Math.max(0, Math.min(ASPD_MAX, Math.round(200 - intervalMs / 20)));
}

/** 由普攻間隔換算每秒普攻次數（未取整，交給呼叫端依語系格式化）。 */
export function attacksPerSecondFromIntervalMs(intervalMs: number): number {
  if (!Number.isFinite(intervalMs) || intervalMs <= 0) return 0;
  return 1000 / intervalMs;
}

/** 由顯示用 ASPD 反推每秒普攻次數（ASPD 已取整時使用）。 */
export function attacksPerSecondFromAspd(aspd: number): number {
  const quotient = 200 - aspd;
  return quotient > 0 ? 50 / quotient : 0;
}

/** 攻擊速度列的顯示數值：三欄相加必定等於總計。 */
export interface AttackSpeedRow {
  /** 角色自帶＝武器基礎攻速換算的 ASPD（含自身敏捷）。 */
  readonly base: number;
  /** 裝備造成的 ASPD 差值（相對沒有裝備時的階段）。 */
  readonly gear: number;
  /** 局內加成造成的 ASPD 差值（含其他加速與四捨五入的誤差）。 */
  readonly run: number;
  /** 戰鬥實際使用的 ASPD。 */
  readonly total: number;
}

/**
 * 由各階段的實際普攻間隔算出 ASPD 分項。
 *
 * - 角色自帶：武器間隔套用自帶敏捷的加速。
 * - 裝備加成：穿著裝備的階段相對「無裝備但含素質」階段的 ASPD 差。
 * - 局內加成：總計扣掉前兩欄，因此等級、升級卡、料理、祝福與臨時增益都在這裡，
 *   四捨五入的誤差也一併留在這欄，畫面上一樣是「角色自帶 + 裝備 + 局內 = 總計」。
 */
export function buildAttackSpeedRow(
  weaponIntervalMs: number,
  unmountedIntervalMs: number,
  gearIntervalMs: number,
  totalIntervalMs: number,
): AttackSpeedRow {
  const base = aspdFromIntervalMs(weaponIntervalMs);
  const total = aspdFromIntervalMs(totalIntervalMs);
  const gear = aspdFromIntervalMs(gearIntervalMs) - aspdFromIntervalMs(unmountedIntervalMs);
  return { base, gear, run: total - base - gear, total };
}

/** 武器與角色提供的普攻參數。百分比採小數表示，固定加值最後加入。 */
export interface WeaponTiming {
  readonly agi: number;
  readonly baseAspd?: number;
  readonly percent?: number;
  readonly flat?: number;
  readonly actionMs?: number;
}

/** 只在配置或增益變更時重算。以未取整數值產生計時與普攻專屬加算增傷。 */
export function weaponTiming(input: WeaponTiming) {
  const intrinsic = (input.baseAspd ?? 150) + 2.6 * Math.sqrt(Math.max(0, input.agi));
  const rawAspd = intrinsic + Math.max(0, 195 - intrinsic) * (input.percent ?? 0) + (input.flat ?? 0);
  const aspd = Math.min(ASPD_MAX, rawAspd);
  const actionMs = (input.actionMs ?? 1000) * (200 - aspd) / 50;
  if (!Number.isFinite(actionMs) || actionMs <= 0) throw new RangeError('普攻間隔必須為正數。');
  return { rawAspd, aspd, castMs: 0, actionMs, cooldownMs: 0, intervalMs: actionMs, bonus: basicAttackBonus(rawAspd) };
}
