export {
  type EquipmentSlotDefinition, type ItemTierDefinition, type RarityDefinition,
} from './rarity.schema';
export {
  EquipmentSlotId, GearSlotKind, LegacyAffixStat, PrimaryAffixStat, RarityIndex, SecondaryAffixStat,
  SKILL_LEVEL_AFFIX, SlotAffixStat, WeaponType, isHeadGearSlot,
} from './item-identifiers';
export { type ItemTier } from './item-tier.types';
export {
  AFFIX_SLOTS_BY_RARITY, ARMOR_CARD_SLOTS_BY_RARITY, BASIC_AFFIX_BASE_VALUE, BASIC_ATTACK_SKILL_ID,
  DEFENSIVE_AFFIX_POOL, EQUIPMENT_SLOTS, ITEM_TIERS, LEGACY_AFFIX_STAT_MAP, OFFENSIVE_AFFIX_POOL,
  PIERCE_ELIGIBLE_WEAPON_TYPES, PRIMARY_AFFIXES, PRIMARY_AFFIX_BASE_VALUE, RELIC_ITEM_IDS,
  SECONDARY_AFFIXES, SKILL_AFFIX_DAMAGE_RANGE, TWO_HANDED_WEAPON_TYPES, WEAPON_BASE_DAMAGE_RANGE,
  WEAPON_CARD_SLOTS_BY_RARITY,
} from './rarity.catalog';
export {
  AFFIX_TIER_COUNT, affixTierBands, affixTierCap, affixTierFloor, affixTierRange, affixTierUnit,
  affixTierWeight, hasAffixTierBand, rollAffixTier, rollAffixTierValue, type AffixTier,
} from './affix-tiers.rules';
export { AFFIX_TIER_DATA } from './affix-tiers.catalog';
export { RARITIES, getRarityByIndex, rarityPosition } from './rarity.catalog';
export { AFFIX_SLOT_DATA } from './affix-slots.catalog';
export { SLOT_AFFIX_EFFECTS } from './affix-slot-effects.rules';

// 舊版物品介面共用同一公開入口。各領域的實作與測試仍使用自己的目錄。
export * from '../cards';
export * from '../jewels';
export * from '../run-items';
