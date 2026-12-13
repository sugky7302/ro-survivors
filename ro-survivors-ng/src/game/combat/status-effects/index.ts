export {
  EXPANDED_STATUS_IDS, StatusDirection, StatusEffectCategory, StatusImmunityReason,
  StatusRejectionReason, StatusTargetElement, StatusTargetRace, StatusTargetTier,
  type ExpandedStatusId,
} from './status-effect.constants';
export type {
  ActiveStatusInstance,
  AggregatedStatusModifiers,
  ExpandedStatusDefinition,
  MonsterStatusAttack,
  StatusApplicationParams,
  StatusApplicationResult,
  StatusDotConfig,
  StatusImmunityProfile,
  StatusImmunityResult,
  StatusModifierConfig,
  StatusStatWeights,
  StatusTargetStats,
  StatusTickResult,
} from './status-effect.types';

export {
  EXPANDED_STATUS_CATALOG,
  STATUS_DOT_INTERVAL_SEC,
  STATUS_LABEL_KEYS,
  STATUS_RESISTANCE_CAP_STAT,
} from './expanded-statuses.catalog';
export {
  HARD_CC_IMMUNITY_SEC,
  MONSTER_STATUS_ATTACKS,
  MONSTER_STATUS_ATTACK_LIST,
} from './monster-status-attacks.catalog';

export {
  applyDamageToActiveStatuses,
  checkStatusImmunity,
  computeStatusChanceResistance,
  computeStatusDurationResistance,
  computeStatusDurationSec,
  computeStatusStatModifiers,
  deriveMonsterStatusStats,
  evaluateStatusApplication,
  getExpandedStatus,
  getMonsterStatusAttack,
  isExpandedStatusDirection,
  isHardCcStatus,
  isImmuneToStatus,
  listExpandedStatuses,
  listMonsterStatusAttacks,
  tickActiveStatus,
} from './status-effect.rules';
