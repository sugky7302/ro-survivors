import data from '../data/boss-trees.data.json';
import type { BossTreeDefinition } from './boss-trees.schema';

const trees = new Map((data.trees as BossTreeDefinition[]).map((tree) => [tree.monsterId, tree]));

/** 查詢已啟用版本 1 行為樹的首領。 */
export function bossTreeDefinition(monsterId: string): BossTreeDefinition | undefined {
  return trees.get(monsterId);
}
