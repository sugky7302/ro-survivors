import { getCardById, getExpandedCardById } from '../items';
import { REGION_ACHIEVEMENTS } from '../achievements/region-achievements';
import { COSMETIC_CATALOG, cosmeticDefinition } from '../cosmetics/cosmetics.rules';
import { COSMETIC_KILL_GOAL } from '../cosmetics/cosmetics.constants';
import { huntPool } from '../loot/hunt-drops';
import type { WorldEntry } from '../stages/world-map.catalog';
import { WorldEntryMode } from '../stages/world-map.constants';
import type {
  AdventureGoal, GoalAccount, GoalCandidate, GoalProgress,
} from './adventure-goals.types';

/** 入口內的普通魔物、小頭目與 MVP。 */
function entryMonsters(entry: WorldEntry): readonly string[] {
  const gate = entry.gate;
  if (!gate) return [];
  return [...new Set([...gate.monsters, ...gate.minis.map(boss => boss.id), gate.mvp.id])];
}

/** 兩個目標是否相同。 */
export function sameGoal(a: AdventureGoal | undefined, b: AdventureGoal | undefined): boolean {
  return !!a && !!b && a.kind === b.kind && a.id === b.id;
}

/** 列出狩獵入口可追蹤的目標：本區卡片、掉落造型、討伐造型與區域成就造型。 */
export function listEntryGoals(entry: WorldEntry, expanded: boolean): readonly GoalCandidate[] {
  if (!entry.gate || entry.mode !== WorldEntryMode.Hunt) return [];
  const monsters = entryMonsters(entry);
  const found = new Map<string, { goal: AdventureGoal; source: GoalCandidate['source']; monsters: Set<string> }>();
  const add = (goal: AdventureGoal, source: GoalCandidate['source'], monster?: string): void => {
    const key = goal.kind + ':' + goal.id;
    const row = found.get(key) ?? { goal, source, monsters: new Set<string>() };
    if (monster) row.monsters.add(monster);
    found.set(key, row);
  };
  for (const monster of monsters) {
    const pool = huntPool(entry.entryId, monster, expanded);
    if (pool.cardId) add({ kind: 'card', id: pool.cardId }, 'cardDrop', monster);
    for (const { id } of pool.equipment) {
      if (cosmeticDefinition(id)?.drop) add({ kind: 'cosmetic', id }, 'gearDrop', monster);
    }
  }
  for (const definition of COSMETIC_CATALOG) {
    const hits = definition.kills?.filter(id => monsters.includes(id)) ?? [];
    for (const monster of hits) add({ kind: 'cosmetic', id: definition.id }, 'kills', monster);
  }
  const prefix = entry.stageId + ':';
  for (const achievement of REGION_ACHIEVEMENTS) {
    if (achievement.measure.kind === 'kills' && achievement.measure.ids.some(id => id.startsWith(prefix))) {
      add({ kind: 'cosmetic', id: achievement.reward }, 'achievement');
    }
  }
  return [...found.values()].map(row => ({ goal: row.goal, source: row.source, monsters: [...row.monsters] }));
}

/** 目標名稱的語系鍵。找不到定義時回傳 undefined。 */
export function goalNameKey(goal: AdventureGoal, expanded = true): string | undefined {
  if (goal.kind === 'cosmetic') return cosmeticDefinition(goal.id)?.nameKey;
  const card = getCardById(goal.id) ?? (expanded ? getExpandedCardById(goal.id) : undefined);
  return card?.englishName ?? card?.name;
}

/** 依帳號資料計算進度。討伐造型以累計討伐數為準，其餘為已取得與否。 */
export function goalProgress(candidate: GoalCandidate, account: GoalAccount): GoalProgress | undefined {
  const { goal, source } = candidate;
  const nameKey = goalNameKey(goal);
  if (!nameKey) return undefined;
  if (goal.kind === 'card') {
    const has = (account.cards[goal.id] ?? 0) > 0 || account.socketedCards.includes(goal.id);
    return { goal, source, nameKey, current: has ? 1 : 0, target: 1, done: has };
  }
  const owned = account.ownedCosmetics.includes(goal.id);
  if (source === 'kills') {
    const ids = cosmeticDefinition(goal.id)?.kills ?? [];
    const total = ids.reduce((sum, id) => sum + (account.kills[id] ?? 0), 0);
    const current = owned ? COSMETIC_KILL_GOAL : Math.min(COSMETIC_KILL_GOAL, total);
    return { goal, source, nameKey, current, target: COSMETIC_KILL_GOAL, done: owned || current >= COSMETIC_KILL_GOAL };
  }
  return { goal, source, nameKey, current: owned ? 1 : 0, target: 1, done: owned };
}

/** 一局前後的進度變化，供結算與撿取提示顯示。 */
export interface GoalChange {
  readonly progress: GoalProgress;
  readonly before: number;
}

/** 比較結算前後的帳號資料。目標不屬於此入口或定義已消失時回傳 undefined。 */
export function goalRunChange(
  entry: WorldEntry, goal: AdventureGoal, expanded: boolean, before: GoalAccount, after: GoalAccount,
): GoalChange | undefined {
  const candidate = listEntryGoals(entry, expanded).find(row => sameGoal(row.goal, goal));
  const progress = candidate && goalProgress(candidate, after);
  const earlier = candidate && goalProgress(candidate, before);
  return progress && earlier ? { progress, before: earlier.current } : undefined;
}
