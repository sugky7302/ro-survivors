import source from '../data/battle-tables.data.json';
import legacySources from '../../../../public/locales/en-us/battle.json';
import { restoreCatalogSource } from '@shared/lib/i18n';
import type { MonsterGearDropEntry, RunItemSpec } from './battle-tables.schema';

export type { MonsterGearDropEntry, RunItemSpec, RunItemStatRatio } from './battle-tables.schema';

/** 依怪物識別碼查找原作的裝備與卡片掉落。 */
export const MONSTER_GEAR_DROPS: Readonly<Record<string, readonly MonsterGearDropEntry[]>> = source.gearDrops;
export const MONSTER_CARD_DROPS: Readonly<Record<string, number>> = source.cardDrops;

/** 保留既有戰鬥名稱查找語境，同步查找局內道具數值。 */
export const RUN_ITEM_SPECS = restoreCatalogSource(
  source.runItems as unknown as Readonly<Record<string, RunItemSpec>>, 'battle', legacySources,
);
