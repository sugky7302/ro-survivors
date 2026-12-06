export { ELITE_MULTIPLIERS, eliteMonsterHp, getMonster, isBoss, isMini, isMvp, monstersByTier, scaledMonsterHp } from './model/monster-rules';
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
export type { MonsterDef, MonsterTier, RangedAttack } from './model/monster';
export { MONSTER_DIE_SOUNDS } from './model/data/monsters.data';
export type { MonsterCardDrop } from './model/data/monster-cards.data';
