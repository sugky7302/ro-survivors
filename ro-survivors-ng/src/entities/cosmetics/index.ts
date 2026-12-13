export {
  TOWER_DYE_REWARDS, nextTowerDyeReward,
  COSMETIC_CATALOG, COSMETIC_HIDE, COSMETIC_KILL_GOAL, COSMETIC_SLOTS, COSMETICS_STORAGE_KEY,
  applyCosmeticAppearance, cosmeticDefinition, festivalCosmeticIds, grantCosmetics, nextTowerCosmetic,
  unlockKillCosmetics, unlockLootCosmetics,
  wearCosmetic, wornCosmetics,
} from '@game/inventory';
export type { TowerDyeReward, CosmeticAppearance, CosmeticCollection, CosmeticDefinition, CosmeticSlot, WornCosmetics } from '@game/inventory';
export { parseCosmeticCollection } from '@game/inventory';
