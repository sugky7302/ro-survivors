import { RarityIndex } from '../items/item-identifiers';

/** 蟻后專屬獎勵表：頂冠、皇冠、安全戒指。權重沿用上游 4／3／3。 */
export const MAYA_WORLD_LOOT = Object.freeze([
  Object.freeze({ id: 2234, weight: 4 }),
  Object.freeze({ id: 2235, weight: 3 }),
  Object.freeze({ id: 2615, weight: 3 }),
]);

/** 蟻后掉落一律是最高品質。 */
export const MAYA_WORLD_LOOT_QUALITY = RarityIndex.Relic;

/** 依權重抽出蟻后掉落。`random` 必須回傳 [0, 1)。 */
export function mayaWorldGear(random: () => number): number {
  const total = MAYA_WORLD_LOOT.reduce((sum, item) => sum + item.weight, 0);
  let roll = random() * total;
  for (const item of MAYA_WORLD_LOOT) {
    roll -= item.weight;
    if (roll < 0) return item.id;
  }
  return MAYA_WORLD_LOOT[MAYA_WORLD_LOOT.length - 1]!.id;
}
