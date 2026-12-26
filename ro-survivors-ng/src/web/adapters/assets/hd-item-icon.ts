import { HD_EQUIPMENT_IDS } from './hd-equipment.generated';

/** 僅替換已收錄的標準物品圖示。保留自訂素材網址、卡片和其他類型的原圖。 */
export function resolveHdItemIcon(original: string): string | null {
  const match = /^assets\/items\/([1-9]\d*)\.png$/.exec(original);
  if (!match || !HD_EQUIPMENT_IDS.has(Number(match[1]))) return null;
  return 'hd/items/v2/' + match[1] + '.webp';
}
