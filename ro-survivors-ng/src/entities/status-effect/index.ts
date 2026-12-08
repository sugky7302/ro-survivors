export { EXPANDED_STATUS_IDS } from './model/status-effect';
export {
  type ActiveStatusInstance,
  type AggregatedStatusModifiers,
  type ExpandedStatusDefinition,
  type ExpandedStatusId,
  type MonsterStatusAttack,
  type StatusApplicationParams,
  type StatusApplicationResult,
  StatusDirection,
  type StatusDotConfig,
  StatusEffectCategory,
  type StatusImmunityProfile,
  StatusImmunityReason,
  type StatusImmunityResult,
  type StatusModifierConfig,
  StatusRejectionReason,
  type StatusStatWeights,
  StatusTargetElement,
  StatusTargetRace,
  type StatusTargetStats,
  StatusTargetTier,
  type StatusTickResult,
} from './model/status-effect';

export {
  EXPANDED_STATUS_CATALOG,
  STATUS_DOT_INTERVAL_SEC,
  STATUS_LABEL_KEYS,
  STATUS_RESISTANCE_CAP_STAT,
} from './model/data/expanded-statuses.data';
export {
  HARD_CC_IMMUNITY_SEC,
  MONSTER_STATUS_ATTACKS,
  MONSTER_STATUS_ATTACK_LIST,
} from './model/data/monster-status-attacks.data';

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
} from './model/status-effect.rules';
