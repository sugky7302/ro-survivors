import { gearAffixOrder } from '@web/ui/item';

/** 只讀取排序所需的識別碼，讓鑄造候選與已結算詞綴使用同一套順位。 */
interface AffixKey {
  readonly stat: string;
  readonly skill?: string;
}

/** 先區分固定與隨機欄，再依共用順位排列副本。相同順位維持原順序。 */
export function displayRows<T>(rows: readonly T[], key: (row: T) => AffixKey, fixed = 0): T[] {
  /** 排序範圍限於同一來源，避免固定詞綴被隨機詞綴穿插。 */
  const sorted = (group: T[]) => group.sort((a, b) => {
    const left = key(a);
    const right = key(b);
    return gearAffixOrder(left.stat, left.skill) - gearAffixOrder(right.stat, right.skill);
  });
  return [...sorted(rows.slice(0, fixed)), ...sorted(rows.slice(fixed))];
}

/** 以原始索引提交鎖定、洗鍊與候選選擇，排序只改變畫面位置。 */
export function indexedAffixes<T extends AffixKey>(values: readonly T[]) {
  return displayRows(values.map((value, index) => ({ value, index })), row => row.value);
}
