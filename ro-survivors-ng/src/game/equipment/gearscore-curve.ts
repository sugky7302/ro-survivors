import type { ItemTier } from './equipment.types';

/** 第 11.2 節的單件目標與第 412b 批獨立校準樣本的參數。 */
interface GearScoreCurve {
  readonly target: number;
  readonly rate: number;
  readonly effect: number;
  readonly center: number;
  readonly exponent: number;
}

const curves: Readonly<Record<number, readonly GearScoreCurve[]>> = {
  [-1]: [
    { target: 5, rate: 1.58, effect: 0, center: 8, exponent: 0.05430346 },
    { target: 8, rate: 2.42, effect: 0, center: 15, exponent: 0.04720769 },
    { target: 13, rate: 3.98, effect: 0, center: 23, exponent: 0.10764846 },
  ],
  [0]: [
    { target: 10, rate: 1.58, effect: 0, center: 8, exponent: 0.07806097 },
    { target: 16, rate: 2.42, effect: 0, center: 17, exponent: 0.07107806 },
    { target: 26, rate: 3.98, effect: 0, center: 25, exponent: 0.08840989 },
  ],
  [1]: [
    { target: 16, rate: 1.58, effect: 0, center: 14, exponent: 0.06585503 },
    { target: 24, rate: 2.42, effect: 0, center: 24, exponent: 0.09574408 },
    { target: 39, rate: 3.98, effect: 0, center: 34, exponent: 0.09682272 },
  ],
  [2]: [
    { target: 23, rate: 1.75, effect: 0, center: 21, exponent: 0.08639322 },
    { target: 34, rate: 2.57, effect: 0, center: 34, exponent: 0.10613928 },
    { target: 54, rate: 4.11, effect: 0, center: 45, exponent: 0.11145341 },
  ],
  [3]: [
    { target: 29, rate: 1.75, effect: 0, center: 34, exponent: 0.09810724 },
    { target: 42, rate: 2.57, effect: 0, center: 50, exponent: 0.15182832 },
    { target: 68, rate: 4.11, effect: 0, center: 65, exponent: 0.14556746 },
  ],
  [4]: [
    { target: 41, rate: 1.97, effect: 0.25, center: 46, exponent: 0.13997094 },
    { target: 57, rate: 2.75, effect: 0.25, center: 66, exponent: 0.14664063 },
    { target: 88, rate: 4.29, effect: 0.25, center: 85, exponent: 0.15057650 },
  ],
  [5]: [
    { target: 42, rate: 1.97, effect: 1.5, center: 46, exponent: 0.15712568 },
    { target: 64, rate: 2.99, effect: 1.5, center: 78, exponent: 0.19415277 },
    { target: 97, rate: 4.53, effect: 1.5, center: 102, exponent: 0.18843987 },
  ],
};

/** 依品質與裝備等級壓縮舊本體分布，並加入裝備上實際擁有的效果點。 */
export function calibrateGearScore(raw: number, quality: number, tier: ItemTier, effectPoints: number): number {
  const curve = curves[Math.max(-1, Math.min(5, Math.round(quality)))]?.[tier - 1];
  if (!curve) return raw;
  const pointsPerEffect = curve.rate * 3.3;
  const budget = curve.target - curve.effect * pointsPerEffect;
  const weight = ((raw + 1) / (curve.center + 1)) ** curve.exponent;
  return Math.round(budget * weight + effectPoints * pointsPerEffect);
}

/** 玩家鑄造詞綴每點本體權重換成的 GS。取曲線中心的平均比例的約七成，避免鑄造裝備遠超目標 GS。 */
export function affixScoreSlope(quality: number, tier: ItemTier): number {
  const curve = curves[Math.max(-1, Math.min(5, Math.round(quality)))]?.[tier - 1];
  if (!curve) return 1;
  const budget = curve.target - curve.effect * curve.rate * 3.3;
  return (budget / (curve.center + 1)) * 0.35;
}
