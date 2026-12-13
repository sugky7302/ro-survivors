import source from './data/expanded-statuses.data.json';
import type { ExpandedStatusDefinition } from './expanded-statuses.schema';
import type { ExpandedStatusId } from './status-effect.constants';

/** 異常狀態規則共用的抗性分與持續傷害間隔。 */
export const STATUS_RESISTANCE_CAP_STAT = source.resistanceCapStat;
export const STATUS_DOT_INTERVAL_SEC = source.dotIntervalSec;

/** 依異常狀態識別碼查找標籤 key。 */
export const STATUS_LABEL_KEYS: Readonly<Record<ExpandedStatusId, string>> =
  source.labelKeys;

/** 依異常狀態識別碼查找定義及數值。 */
export const EXPANDED_STATUS_CATALOG = source.statuses as Readonly<Record<ExpandedStatusId, ExpandedStatusDefinition>>;
