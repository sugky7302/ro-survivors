export { EXPANDED_STATUS_IDS } from './model/status-effect';
export type {
  ActiveStatusInstance,
  AggregatedStatusModifiers,
  ExpandedStatusDefinition,
  ExpandedStatusId,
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
  STATUS_RESISTANCE_CAP_STAT,
} from './model/data/expanded-statuses.data';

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
  isExpandedStatusDirection,
  isImmuneToStatus,
  listExpandedStatuses,
  tickActiveStatus,
} from './model/status-effect.rules';
