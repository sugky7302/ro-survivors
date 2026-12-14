import { computeRarityWeights } from '../combat/battle-constants';

/** 尋寶只改變指定階級以上的相對權重，保留禁掉項目的零值。 */
export function adjustDiscoveryWeights(weights: number[], start: number, bonus: number): void {
  for (let i = start; i < weights.length; i++) weights[i] *= 1 + Math.max(0, bonus);
}

/** 只對稀有以上的合格權重套用一次尋寶率與幸運祕藥的合計值。 */
export function rollExpeditionQuality(discovery: number, easyMode: boolean, rng: () => number, floor = 0): number {
  const weights = computeRarityWeights(floor, 0, easyMode);
  adjustDiscoveryWeights(weights, 2, discovery);
  let roll = rng() * weights.reduce((sum, weight) => sum + weight, 0);
  for (let i = 0; i < 4; i++) {
    roll -= weights[i];
    if (roll < 0) return i;
  }
  return 4;
}
