import { EXPANSION_GEAR_DROPS, EXPANSION_GEAR_SOURCES, PYRAMID_GEAR_SOURCES } from '../stages/stages.catalog';
import { MONSTER_GEAR_DROPS, STANDALONE_WEAPON_DROPS } from './monster-drops.catalog';
import type { MonsterGearDropEntry } from './monster-drops.schema';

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
