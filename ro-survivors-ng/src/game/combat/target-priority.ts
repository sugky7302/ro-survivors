import { MonsterTier } from '../monsters/monster.constants';

/** 支援模擬器怪物與技能、天賦的目標快照。 */
type RankedEnemy =
  | { readonly tier: MonsterTier; readonly elite: boolean }
  | { readonly isBoss: boolean; readonly isElite?: boolean };

/** 為已通過射程與可選取條件的怪物提供首領、菁英、普通的優先層級。 */
export function targetPriority(enemy: RankedEnemy): number {
  if ('tier' in enemy) {
    return enemy.tier !== MonsterTier.Normal ? 2 : enemy.elite ? 1 : 0;
  }
  return enemy.isBoss ? 2 : enemy.isElite ? 1 : 0;
}

/** 將首領排在最前。同層回傳 0，讓呼叫端保留該技能的排序。 */
export function compareTargetPriority(left: RankedEnemy, right: RankedEnemy): number {
  return targetPriority(right) - targetPriority(left);
}

/** 依優先層級填補目標名額。同層以戰鬥亂數抽取，且一次施放各取一次。 */
export function pickRandomTargets<T extends RankedEnemy>(
  eligible: readonly T[], count: number, rng: () => number,
): T[] {
  const remaining = eligible.slice().sort(compareTargetPriority);
  const selected: T[] = [];
  while (selected.length < count && remaining.length) {
    const tier = targetPriority(remaining[0]!);
    const nextTier = remaining.findIndex((enemy) => targetPriority(enemy) !== tier);
    const size = nextTier < 0 ? remaining.length : nextTier;
    const index = Math.floor(rng() * size);
    selected.push(remaining.splice(index, 1)[0]!);
  }
  return selected;
}
