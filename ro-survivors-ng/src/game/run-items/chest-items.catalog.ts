import data from './data/chest-items.data.json';
import type { ChestItemDescription } from './chest-items.schema';

const chestItems = data.items as unknown as readonly ChestItemDescription[];

const damagePoints = chestItems.find(item => item.id === 'p_dmg')?.effects[0]?.qualityPoints;
if (!damagePoints) throw new Error('寶箱目錄缺少傷害藥水的品質點數。');

/** 依普通至最高品質排列，供選卡與百科共用同一份倍率。 */
export const DAMAGE_POTION_QUALITY_POINTS = damagePoints;

/** 依原始排列回傳指定欄位的道具，供百科與選卡共用。 */
export function chestItemsByGroup(group: ChestItemDescription['slot']): readonly ChestItemDescription[] {
  return chestItems.filter(item => item.slot === group);
}
