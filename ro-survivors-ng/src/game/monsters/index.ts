export {
  ELITE_MULTIPLIERS,
  MONSTER_ATTRIBUTES,
  MONSTER_DIE_SOUNDS,
  MONSTER_SUBSTITUTE_SOUND_IDS,
  eliteMonsterHp,
  getMonster,
  getMonsterAttributes,
  getOriginalMonsterAttributes,
  isBoss,
  isMini,
  isMvp,
  monstersByTier,
  scaledMonsterHp,
} from './monsters.rules';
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
} from './monster-behaviors.rules';
export type {
  MonsterFuseSpec,
  MonsterHatchSpec,
  MonsterSproutSpec,
  MonsterSummonSpec,
  PlannedMonsterSpawn,
} from './monster-behaviors.rules';
export { MonsterTier } from './monster.constants';
export type { MonsterDef, RangedAttack } from './monsters.schema';
export type { MonsterCardDrop } from './monster-cards.schema';
export type { MonsterAttributes } from './monster-attributes.schema';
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
} from './monster-attributes';
export {
  type ElementLevel,
  MonsterElement,
  MonsterRace,
  MonsterSize,
} from './monster-attributes';
export {
  ELEMENT_TABLE,
  WEAPON_SIZE_CATEGORIES,
  WEAPON_SIZE_TABLE,
  WEAPON_WTYPE_TO_SIZE_CATEGORY,
  elementMultiplier,
  resolveWeaponSizeCategory,
  sizeMultiplier,
} from './combat-tables';
export type { WeaponSizeCategory } from './combat-tables';
export { bossTreeDefinition } from './boss-trees.catalog';
export type {
  BossAtom, BossProgram, BossProgramNode, BossTreeAction, BossTreeCondition, BossTreeDefinition, BossTreeNode, BossTreePhase,
} from './boss-trees.schema';
export { listMonsterNameKeys } from './monsters.catalog';
export * from '../combat/status-effects';
