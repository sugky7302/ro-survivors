import {
  EXPANSION_GEAR_DROPS, EXPANSION_GEAR_SOURCES, PYRAMID_GEAR_SOURCES, STANDALONE_WEAPON_DROPS,
} from '@entities/stage';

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

/** 依本局規則取得裝備擲骰順序。擴充項目重複時保留既有掉落率。 */
export function getMonsterGearDrops(
  monsterId: string,
  standaloneBalanceRules = false,
  expansionGearRules = false,
): readonly MonsterGearDropEntry[] {
  const gearSource = PYRAMID_GEAR_SOURCES[monsterId] ?? monsterId;
  const base = MONSTER_GEAR_DROPS[gearSource] ?? [];
  const standalone = standaloneBalanceRules ? STANDALONE_WEAPON_DROPS[gearSource] ?? [] : [];
  const existing = standalone.length > 0 ? [...base, ...standalone] : base;
  if (!expansionGearRules) return existing;

  const additions = EXPANSION_GEAR_DROPS[monsterId] ?? [];
  const sourceId = EXPANSION_GEAR_SOURCES[monsterId];
  const inherited = sourceId ? MONSTER_GEAR_DROPS[sourceId] ?? [] : [];
  if (additions.length === 0 && inherited.length === 0) return existing;

  const distinctDrops = new Map<number, MonsterGearDropEntry>();
  for (const drop of [...existing, ...additions, ...inherited]) {
    if (!distinctDrops.has(drop.id)) distinctDrops.set(drop.id, drop);
  }
  return [...distinctDrops.values()];
}

/** 依怪物識別碼查找專屬卡片。 */
export const MONSTER_CARD_DROPS = withDropAliases<number>(source.cardDrops);

/** 依局內道具識別碼查找數值及標籤 key。 */
export const RUN_ITEM_SPECS = source.runItems as unknown as Readonly<Record<string, RunItemSpec>>;
