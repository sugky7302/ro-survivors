import { qualityColors } from '@web/shared/quality-colors';
import { RARITIES as rules, rarityPosition, type RarityDefinition as Rule } from '@game/items';

/** 在遊戲稀有度上附加既有介面與場景所需的色碼。 */
export type RarityDefinition = Rule & ReturnType<typeof qualityColors>;

export const RARITIES: readonly RarityDefinition[] = rules.map(row => ({ ...row, ...qualityColors(row.index) }));

/** 沿用遊戲的索引邊界規則，回傳附帶色碼的共用資料列。 */
export function getRarityByIndex(quality = 0): RarityDefinition {
  return RARITIES[rarityPosition(quality)];
}

/** 提供淺色介面使用的品質色碼。 */
export function getRarityHexColor(quality = 0): string {
  return getRarityByIndex(quality).hex;
}
