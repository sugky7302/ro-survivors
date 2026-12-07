export { EXPANDED_STATUS_IDS } from './model/status-effect';
export type {
  ActiveStatusInstance,
  AggregatedStatusModifiers,
  ExpandedStatusDefinition,
  ExpandedStatusId,
  MonsterStatusAttack,
  StatusApplicationParams,
  StatusApplicationResult,
  StatusDirection,
  StatusDotConfig,
  StatusEffectCategory,
  StatusImmunityProfile,
  StatusImmunityReason,
  StatusImmunityResult,
  StatusModifierConfig,
  StatusRejectionReason,
  StatusStatWeights,
  StatusTargetElement,
  StatusTargetRace,
  StatusTargetStats,
  StatusTargetTier,
  StatusTickResult,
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
