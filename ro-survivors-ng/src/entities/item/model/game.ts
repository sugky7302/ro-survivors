export {
  EQUIPMENT_SLOTS, EquipmentSlotId, RARITIES, SKILL_LEVEL_AFFIX, affixTierRange, getRarityByIndex,
  rarityPosition, type RarityDefinition,
} from '@game/items';
export {
  FORGE_QUALITIES, FORGE_RANDOM_STATS, ForgeQuality, ForgeSkillEffectKind, GearEffectKind, RUNES,
  SKILL_LEVEL_NAMES, gearSummary, computeRefinedBaseStats, equipmentNameKey, forgeQualityForState, formatItemDisplayName,
  getAffixStatEffects, getEffectiveItemTier, getEquipmentById, getGearAffixRefineMultiplier,
  getGearBaseBonuses, getGearInnateRefineMultiplier, getRareImplicitEffects, isRuneId,
  isSkillLevelTarget, matchRuneWord, materializeForge, readForgeState, resolveGearEffects,
  type GearAffix, type GearInstance,
} from '@game/equipment';
