import source from '../data/battle-tables.data.json';
import type { MonsterGearDropEntry, RunItemSpec } from './battle-tables.schema';

export type { MonsterGearDropEntry, RunItemSpec, RunItemStatRatio } from './battle-tables.schema';

/** 讓新遭遇共用既有怪物的整份掉落表及掉落率。 */
function withDropAliases<T>(drops: Readonly<Record<string, T>>): Readonly<Record<string, T>> {
  const result = { ...drops };
  for (const [monsterId, sourceId] of Object.entries(source.dropAliases)) {
    const drop = drops[sourceId];
    if (drop !== undefined) result[monsterId] = drop;
  }
  return result;
}

/** 依怪物識別碼查找裝備與掉落率。 */
export const MONSTER_GEAR_DROPS = withDropAliases<readonly MonsterGearDropEntry[]>(source.gearDrops);

/** 依怪物識別碼查找專屬卡片。 */
export const MONSTER_CARD_DROPS = withDropAliases<number>(source.cardDrops);

/** 依局內道具識別碼查找數值及標籤 key。 */
export const RUN_ITEM_SPECS = source.runItems as unknown as Readonly<Record<string, RunItemSpec>>;
