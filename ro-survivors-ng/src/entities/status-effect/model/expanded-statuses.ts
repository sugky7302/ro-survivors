import source from '../data/expanded-statuses.data.json';
import legacySources from '../../../../public/locales/en-us/battle.json';
import { restoreCatalogSource } from '@shared/lib/i18n';
import type { ExpandedStatusDefinition } from './expanded-statuses.schema';
import type { ExpandedStatusId } from './status-identifiers';

/** 異常狀態規則共用的抗性分與持續傷害間隔。 */
export const STATUS_RESISTANCE_CAP_STAT = source.resistanceCapStat;
export const STATUS_DOT_INTERVAL_SEC = source.dotIntervalSec;

/** 舊版顯示介面使用的狀態標籤來源。 */
export const STATUS_LABEL_KEYS: Readonly<Record<ExpandedStatusId, string>> =
  restoreCatalogSource(source.labelKeys, 'battle', legacySources);

/** 異常狀態定義，保留原有名稱查找及數值。 */
export const EXPANDED_STATUS_CATALOG = restoreCatalogSource(
  source.statuses as Readonly<Record<ExpandedStatusId, ExpandedStatusDefinition>>, 'battle', legacySources,
);
