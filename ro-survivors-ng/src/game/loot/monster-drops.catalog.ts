import source from './data/monster-drops.data.json';
import type { HuntDrop, MonsterGearDropEntry } from './monster-drops.schema';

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

/** 選關預覽與實戰共用的追加裝備。舊版單局可略過此表。 */
export const STANDALONE_WEAPON_DROPS: Readonly<Partial<Record<string, readonly MonsterGearDropEntry[]>>> =
  source.standaloneWeaponDrops;

/** 限定入口的物品取代同一物品的通用來源。 */
export const HUNT_DROPS = source.huntDrops as readonly HuntDrop[];
