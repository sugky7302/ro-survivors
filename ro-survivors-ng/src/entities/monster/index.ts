export {
  ELITE_MULTIPLIERS,
  eliteMonsterHp,
  getMonster,
  getMonsterAttributes,
  getOriginalMonsterAttributes,
  isBoss,
  isMini,
  isMvp,
  monstersByTier,
  scaledMonsterHp,
} from './model/monster-rules';
export {
  FUSE_HIT_MARGIN,
  FUSE_PIXELS_PER_METER,
  FUSE_TOUCH_MARGIN,
  MONSTER_FUSE_SPECS,
  MONSTER_HATCH_SPECS,
  MONSTER_SPROUT_SPECS,
  MONSTER_SUMMON_ANGLE_JITTER,
  MONSTER_SUMMON_CAST_LOCK_SEC,
  MONSTER_SUMMON_RING_RADIUS,
  MONSTER_SUMMON_SPECS,
  canMonsterSprout,
  evaluateMonsterFlee,
  evaluateMonsterFuse,
  evaluateMonsterHatch,
  getMonsterSummonSpecs,
  planMonsterSplit,
  shouldCountMonsterKill,
} from './model/monster-behaviors';
export type {
  MonsterFuseSpec,
  MonsterHatchSpec,
  MonsterSproutSpec,
  MonsterSummonSpec,
  PlannedMonsterSpawn,
} from './model/monster-behaviors';
export { type MonsterDef, MonsterTier, type RangedAttack } from './model/monster';
export { MONSTER_DIE_SOUNDS } from './model/data/monsters.data';
export type { MonsterCardDrop } from './model/data/monster-cards.data';
export {
  ELEMENT_LABEL_KEYS,
  ELEMENT_LEVELS,
  MONSTER_ELEMENTS,
  MONSTER_RACES,
  MONSTER_SIZES,
  ORIGINAL_ELEMENT_SELF_RESIST,
  ORIGINAL_ELEMENT_STRENGTHS,
  RACE_LABEL_KEYS,
  SIZE_LABEL_KEYS,
  getOriginalElementResistance,
  getOriginalElementWeaknesses,
} from './model/monster-attributes';
export {
  type ElementLevel,
  type MonsterAttributes,
  MonsterElement,
  MonsterRace,
  MonsterSize,
} from './model/monster-attributes';
export { MONSTER_ATTRIBUTES } from './model/data/monster-attributes.data';
export {
  ELEMENT_TABLE,
  WEAPON_SIZE_CATEGORIES,
  WEAPON_SIZE_TABLE,
  WEAPON_WTYPE_TO_SIZE_CATEGORY,
  elementMultiplier,
  resolveWeaponSizeCategory,
  sizeMultiplier,
} from './model/combat-tables';
export type { WeaponSizeCategory } from './model/combat-tables';
