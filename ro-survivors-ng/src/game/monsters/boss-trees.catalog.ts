import data from './data/boss-trees.data.json';
import type { BossTreeDefinition } from './boss-trees.schema';

const trees = new Map((data.trees as BossTreeDefinition[]).map((tree) => [tree.monsterId, tree]));

// 雪夜祭獨立保存等級與屬性，招式沿用同類首領。
const snowTrees: Readonly<Record<string, string>> = {
  knight_of_windstorm: 'stormy_knight', garm: 'hatii',
  xmas_jakk: 'dancing_dragon', xmas_ice_titan: 'wooden_golem', snowier: 'wanderer',
  antonio: 'live_peach_tree', xmas_goblin: 'rice_cake_boy', xmas_orc: 'spring_rabbit',
};

/** 查詢已啟用版本 1 行為樹的首領。 */
export function bossTreeDefinition(monsterId: string): BossTreeDefinition | undefined {
  return trees.get(snowTrees[monsterId] ?? monsterId);
}
