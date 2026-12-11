export {
  type AffixStatKey,
  type ComputedItemBaseStats,
  type EquipmentDefinition,
  type EquipmentSlotDefinition,
  EquipmentSlotId,
  type GearAffix,
  type GearInstance,
  GearSlotKind,
  type ItemBaseStats,
  type ItemBonusDefinition,
  type ItemStatEffect,
  type ItemTier,
  type ItemTierDefinition,
  JobScalingKind,
  LegacyAffixStat,
  PrimaryAffixStat,
  type RareImplicitDefinition,
  type RarityDefinition,
  RarityIndex,
  type RefineAttemptResult,
  type RefineKind,
  type RefineOreDefinition,
  type RefineOreId,
  SecondaryAffixStat,
  type SkillDamageAffix,
} from './model/types';

export {
  GEAR_EFFECTS,
  GearEffectKind,
  gearEffectParam,
  getGearEffect,
  listGearEffects,
  resolveGearEffects,
  rollGearEffects,
} from './model/gear-effects';
export type { GearEffectDefinition, GearEffectsData } from './model/gear-effects.schema';

export {
  EQUIPMENT_CATALOG,
  RARE_IMPLICIT_DEFINITIONS,
  RARE_IMPLICIT_MAP,
} from './model/equipment';

export {
  AFFIX_SLOTS_BY_RARITY,
  ARMOR_CARD_SLOTS_BY_RARITY,
  BASIC_AFFIX_BASE_VALUE,
  BASIC_ATTACK_SKILL_ID,
  DEFENSIVE_AFFIX_POOL,
  EQUIPMENT_SLOTS,
  ITEM_TIERS,
  LEGACY_AFFIX_STAT_MAP,
  OFFENSIVE_AFFIX_POOL,
  PIERCE_ELIGIBLE_WEAPON_TYPES,
  PRIMARY_AFFIXES,
  PRIMARY_AFFIX_BASE_VALUE,
  RARITIES,
  RELIC_ITEM_IDS,
  SECONDARY_AFFIXES,
  SKILL_AFFIX_DAMAGE_RANGE,
  TWO_HANDED_WEAPON_TYPES,
  WEAPON_BASE_DAMAGE_RANGE,
  WEAPON_CARD_SLOTS_BY_RARITY,
} from './model/rarity';

export {
  DEF_FORMULA_CONSTANT,
  MAGIC_WEAPON_ATK_RATIO,
  MAGIC_WEAPON_TYPES,
  MAX_REFINE_LEVEL,
  REFINE_ORES,
  REFINE_ORE_IDS,
  REFINE_ORE_PRICES,
  REFINE_STAT_STEPS,
  REFINE_SUCCESS_RATES,
  SAFE_REFINE_LEVEL,
  SLOT_BASE_DEF,
  WEAPON_TYPE_POWER_WEIGHTS,
} from './model/refine';

export {
  areAffixesValid,
  canEquipInSlot,
  formatItemDisplayName,
  getAffixStatEffects,
  getBaseAffixSlotCount,
  getBasicAttackAffixValue,
  getCardSlotCount,
  getEffectiveItemTier,
  getEquipmentById,
  getEquipmentSlotById,
  getLegacyDropAffixValue,
  getOffensiveAffixPool,
  getPrimaryAffixSuffix,
  getRareImplicitEffects,
  getRarityByIndex,
  getRarityHexColor,
  getSkillDamageAffixes,
  getTierDefinition,
  isLegacyAffixStat,
  isPrimaryAffixStat,
  isRelicItem,
  isSecondaryAffixStat,
  isTwoHandedWeapon,
  isValidGearInstance,
  listEquipmentBySlot,
  normalizeItemTier,
  rarityProbabilities,
  rollRarityIndex,
} from './model/equipment.rules';

export { getGearStatEffects } from './model/gear-effects.rules';
export {
  buildGearAffixLines,
  formatAffix, formatForgeSkillAffix, formatGearAffixLine, formatGearAffixValue, formatSlotGearAffix,
  formatGearStatEffect, type GearAffixLine,
} from './model/gear-affix-lines';

export {
  GEAR_SLOT_LABEL_KEYS, gearBaseStatsSummary, gearMetaText, gearSlotId, gearTooltipContent,
  type GearTooltipGear, type GearTooltipInput,
} from './model/gear-tooltip';

export {
  attemptRefine,
  canRefineInstance,
  computeRawBaseStats,
  computeRefinedBaseStats,
  defToDamageReduction,
  getRefineKind,
  getRefineMultiplier,
  getBaseRefinement,
  getGearAffixRefineMultiplier,
  getRefineOreId,
  getRefineOrePrice,
  getRefineSellRefund,
  getRefineSuccessRate,
  getSafeRefineLevel,
} from './model/refine.rules';

export {
  BASE_GS_WEIGHTS,
  BASE_PICKUP_RADIUS,
  DEF_GS_REFERENCE_POINT,
  DEF_GS_WEIGHT,
  GS_QUALITY_FACTOR,
  GS_SKILL_AFFIX_WEIGHT,
  GS_TIER_BASE,
  GS_TWO_HANDED_MULTIPLIER,
  JOB_SCALING_BY_ID,
  RELATIVE_GS_WEIGHTS,
  SCALING_GS_WEIGHTS,
  calculateItemGearScore,
  calculateLegacyItemGearScore,
  getJobScaling,
  getStatWeights,
  scoreItemBaseStats,
  scoreItemIntrinsic,
  scoreLegacyItemIntrinsic,
  scoreItemSkillAffixes,
  scoreItemTierAndQuality,
  scoreStatEffect,
} from './model/gearscore.rules';
export { computeCardSellPrice, computeItemSellPrice } from './model/sell-price';
export { COLLECTION_EQUIPMENT_IDS } from './model/collection-equipment';

export { buildKeyedGearAffixLines, equipmentGroupId, equipmentNameKey, formatKeyedGearName, translateItemAssetName } from './model/equipment-text';
export { ForgeQuality, ForgeAffixKind, FORGE_QUALITIES, FORGE_MILESTONES, FORGE_MAX_REFINE } from './model/forge.data';
export {
  attemptForge, hasEquippedForgeChoice, forgeAffixAt, forgeChance, forgeOre, forgeQualityAt, forgeQualityForState, forgeRuleAt, forgeStepAt, isForgeBase,
  readForgeState, rollForgePilot, selectForgeAffix,
} from './model/forge.rules';
export type { ForgeState, ForgeRoll } from './model/forge.rules';
export {
  FORGE_LOCK_COST, FORGE_REROLL_LIMIT, FORGE_REROLL_ORE,
  beginForgeReroll, finishForgeReroll, forgeCraftState, forgeRerollCost, toggleForgeLock,
} from './model/forge.rules';
export {
  canConfirmForgeConversion, confirmForgeConversion, previewForgeConversion,
} from './model/forge-conversion.rules';
export type { ForgeConversionPreview } from './model/forge-conversion.rules';
export { forgeV1Quality, projectForgeGearV1 } from './model/forge-projection.rules';
export {
  FORGE_SOCKET_REMOVAL_COST,
  ForgeSocketKind,
  forgeSocketContents,
  forgeSocketLimit,
  forgeSocketQuality,
  quoteForgeSocket,
  type ForgeSocketQuote,
} from './model/forge-sockets.rules';
export { ForgeSkillEffectKind, isForgeSkillEffectKind, type ForgeSkillEffect } from './model/forge-skill-effect';
export { RUNES, RUNE_WORDS, type RuneEffects, type RuneId, type RuneWord } from './model/runes';
export { WIND_FEATHER_SKILLS, activeRuneWord, collectRuneEffects, equippedRuneWords, isRuneId,
  matchRuneWord, possibleRuneWords, type RuneWordSelection, type WindFeatherSkill } from './model/runes.rules';

export {
  pickSlotAffixes, rollSlotDropAffixes, rollTieredSlotAffixes, type SlotAffixPick,
} from './model/affix-slots.rules';
export {
  AFFIX_TIER_COUNT, AFFIX_TIER_DATA, affixTierBands, affixTierCap, affixTierFloor, affixTierRange,
  affixTierUnit, affixTierWeight, hasAffixTierBand, rollAffixTier, rollAffixTierValue, type AffixTier,
} from './model/affix-tiers';
export {
  readGearSkillLevelAffix, type SkillLevelTarget,
} from './model/skill-level-affix.rules';
export { SKILL_LEVEL_AFFIX } from './model/item-identifiers';

export { materializeGearUpgrade, quoteGearUpgrade } from './model/gear-quality-upgrade.rules';
export type { GearUpgradeDraft } from './model/gear-quality-upgrade.rules';

export {
  beginTieredForgeReroll, finishTieredForgeReroll, quoteTieredForgeCraft, toggleTieredForgeLock,
} from './model/tiered-forge-craft.rules';
