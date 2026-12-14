export * from './base-progress';
export type { Imprint } from './imprint';
export { previewImprints, extractImprints, graftChoices, graftImprint, type Workshop } from './forge/mvp-craft';
export { expeditionGearPreview } from './loadouts/expedition-pool';
export { expeditionSets } from './expedition-sets';
export { fpOffers, craftWithFp, type FpOffer } from './forge/fp-craft';
export { promotionBranches, promoteBase } from './forge/blacksmith.rules';
export {
  AffixStatKey, type ComputedItemBaseStats, type EquipmentDefinition, type GearAffix,
  type GearInstance, type ItemBaseStats, type ItemBonusDefinition, type ItemStatEffect,
  JobScalingKind, type RareImplicitDefinition, type RefineAttemptResult, RefineKind,
  type RefineOreDefinition, type RefineOreId, type SkillDamageAffix, type GearQualityUpgrade,
  type RefinementState,
} from './equipment.types';
export {
  GEAR_EFFECTS, GearEffectKind, gearEffectParam, getGearEffect, listGearEffects, resolveGearEffects,
} from './gear-effects.catalog';
export { rollGearEffects } from './gear-effect-roll.rules';
export { type GearEffectDefinition, type GearEffectsData } from './gear-effects.schema';
export { EQUIPMENT_CATALOG, RARE_IMPLICIT_DEFINITIONS, RARE_IMPLICIT_MAP } from './equipment.catalog';
export {
  DEF_FORMULA_CONSTANT, MAGIC_WEAPON_ATK_RATIO, MAGIC_WEAPON_TYPES, MAX_REFINE_LEVEL, REFINE_ORES,
  REFINE_ORE_IDS, REFINE_ORE_PRICES, REFINE_STAT_STEPS, REFINE_SUCCESS_RATES, SAFE_REFINE_LEVEL,
  SLOT_BASE_DEF, WEAPON_TYPE_POWER_WEIGHTS,
} from './refine.catalog';
export {
  areAffixesValid, canDualWield, canEquipInSlot, formatItemDisplayName, getAffixStatEffects, getBaseAffixSlotCount,
  getBasicAttackAffixValue, getCardSlotCount, getEffectiveItemTier, getEquipmentById,
  getEquipmentSlotById, getLegacyDropAffixValue, getOffensiveAffixPool, getPrimaryAffixSuffix,
  getRareImplicitEffects, getSkillDamageAffixes, getTierDefinition, isLegacyAffixStat,
  isPrimaryAffixStat, isRelicItem, isSecondaryAffixStat, isTwoHandedWeapon, isValidGearInstance,
  listEquipmentBySlot, normalizeItemTier, rarityProbabilities, rollRarityIndex, getGearBaseBonuses,
} from './equipment.rules';
export { getGearStatEffects } from './gear-effects.rules';
export {
  attemptRefine, canRefineInstance, computeRawBaseStats, computeRefinedBaseStats,
  defToDamageReduction, getRefineKind, getRefineMultiplier, getBaseRefinement,
  getGearAffixRefineMultiplier, getRefineOreId, getRefineOrePrice, getRefineSellRefund,
  getRefineSuccessRate, getSafeRefineLevel, getGearInnateRefineMultiplier,
} from './refine.rules';
export {
  BASE_GS_WEIGHTS, BASE_PICKUP_RADIUS, DEF_GS_REFERENCE_POINT, DEF_GS_WEIGHT, GS_QUALITY_FACTOR,
  GS_SKILL_AFFIX_WEIGHT, GS_TIER_BASE, GS_TWO_HANDED_MULTIPLIER, JOB_SCALING_BY_ID,
  RELATIVE_GS_WEIGHTS, SCALING_GS_WEIGHTS, calculateItemGearScore, calculateLegacyItemGearScore,
  getJobScaling, getStatWeights, scoreItemBaseStats, scoreItemIntrinsic, scoreLegacyItemIntrinsic,
  scoreItemSkillAffixes, scoreItemTierAndQuality, scoreStatEffect,
} from './gearscore.rules';
export { computeCardSellPrice, computeItemSellPrice } from './sell-price';
export { COLLECTION_EQUIPMENT_IDS } from './collection-equipment.constants';
export { ForgeQuality, ForgeAffixKind } from './forge.constants';
export * from './forge.catalog';
export type { ForgeQualityRule, ForgeStep } from './forge.types';
export { FORGE_SHIELD_EFFECTS } from './forge-shield.rules';
export {
  attemptForge, hasEquippedForgeChoice, forgeAffixAt, forgeChance, forgeOre, forgeQualityAt,
  forgeQualityForState, forgeRuleAt, forgeStepAt, isForgeBase, readForgeState, rollForgePilot,
  selectForgeAffix, type ForgeState, type ForgeRoll, FORGE_LOCK_COST, FORGE_REROLL_LIMIT,
  FORGE_REROLL_ORE, beginForgeReroll, finishForgeReroll, forgeCraftState, forgeRerollCost,
  toggleForgeLock, materializeForge, lockForgeRefineQuality, normalizeLegacyRelic,
} from './forge.rules';
export {
  canConfirmForgeConversion, confirmForgeConversion, previewForgeConversion,
  type ForgeConversionPreview,
} from './forge-conversion.rules';
export { forgeV1Quality, projectForgeGearV1 } from './forge-projection.rules';
export {
  FORGE_SOCKET_REMOVAL_COST, ForgeSocketKind, forgeSocketContents, forgeSocketLimit,
  forgeSocketQuality, quoteForgeSocket, type ForgeSocketQuote,
} from './forge-sockets.rules';
export { ForgeSkillEffectKind, isForgeSkillEffectKind, type ForgeSkillEffect } from './forge-skill-effect';
export { RUNES, RUNE_WORDS, type RuneEffects, type RuneId, type RuneWord } from './runes.catalog';
export {
  WIND_FEATHER_SKILLS, activeRuneWord, collectRuneEffects, equippedRuneWords, isRuneId,
  matchRuneWord, possibleRuneWords, type RuneWordSelection, type WindFeatherSkill,
} from './runes.rules';
export {
  pickSlotAffixes, rollSlotDropAffixes, rollTieredSlotAffixes, type SlotAffixPick,
} from './affix-slots.rules';
export {
  expeditionSkillLevels, readGearSkillLevelAffix, type SkillLevelTarget, isSkillLevelTarget, SKILL_LEVEL_NAMES,
} from './skill-level-affix.rules';
export {
  materializeGearUpgrade, quoteGearUpgrade, type GearUpgradeDraft,
} from './gear-quality-upgrade.rules';
export {
  beginTieredForgeReroll, finishTieredForgeReroll, quoteTieredForgeCraft, toggleTieredForgeLock,
  isTieredForgeCraft,
} from './tiered-forge-craft.rules';
export { repairZeroGearAffixes } from './gear-affix-repair.rules';
export { equipmentNameKey } from './equipment-text-keys';
export { gearSummary } from './stats/gear-summary';
export { computeGearInstanceScore, computeCharacterGearScore } from './stats/gear-score';
export { previewExpedition, expeditionPool, resolveExpedition, type ExpeditionPlan } from './loadouts/expedition-pool';
export type { ExpeditionSelection } from './loadouts/expedition';
export { canJobEquipItem, reconcileSoulLinkerWeapon } from './loadouts/job-equipment';
export {
  PRESET_SLOT_INDICES, isPresetSlotIndex, type PresetSlotIndex, MAX_PRESET_SLOTS, PRESET_MAX_BYTES, PRESETS_STORAGE_KEY, type LoadoutPresetData,
  type LoadoutPresetSlot, type PresetsByCharacter, type ApplyPresetContext, type PresetWarning,
  type ApplyPresetResult,
} from './loadouts/preset.types';
export {
  captureLoadoutPreset, isPresetWithinByteLimit, applyLoadoutPreset,
} from './loadouts/preset.rules';
export {
  type BlacksmithRefinePreview, type BlacksmithRefineOutcome, isRefinableGear,
  getBlacksmithRefinePreview, performLocalRefine, settleForgeAffix, forgeOreRecipe, craftForgeOre,
  forgeRerollKafraCost, FORGE_LOCK_KAFRA_COST, payForgeReroll, settleForgeReroll, payForgeLock,
  getBlacksmithSocketOffer, openBlacksmithSocket, craftRune,
} from './forge/blacksmith.rules';
export {
  blacksmithUpgradeDraft, performBlacksmithUpgrade, blacksmithDismantleDust, canDismantleGear,
  dismantleBlacksmithGear,
} from './forge/blacksmith-upgrade.rules';
export {
  jewelSocketCount, isJewelSocketableGear, socketOrRemoveJewelOnGear, canManageGearSockets,
  type ForgeSocketAddress, type ForgeSocketRemoval, canManageForgeSockets, canInsertForgeSocket,
  insertForgeSocket, forgeSocketRemovalCost, removeForgeSockets,
} from './sockets/gear-socket.rules';
export {
  computeDerivedCombatStats, computeCharacterStats, findOtherHolderName, equipGearItem,
  unequipGearSlot, stripAllEquippedGear, stripEquippedCards, moveEquippedCards, markEquipmentRead,
  computeGearSellPrice, sellGearItem, hasNewEquipmentForCharacter, clearNewEquipmentFlags,
  characterForgePreview, convertCharacterGear,
} from './loadouts/character-gear.rules';
