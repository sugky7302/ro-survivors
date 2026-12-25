/** 將倍率換成強度點（pt）。1 pt 約為 1% 提升，相乘的倍率換算後可以相加。 */
export function toPt(after, before) {
  if (!(after > 0) || !(before > 0)) throw new RangeError('強度點只能比較正數。');
  return 100 * Math.log(after / before);
}

/** 將強度點還原為倍率，供報告顯示實際百分比。 */
export function fromPt(pt) {
  return Math.exp(pt / 100);
}

/** 回傳中位數。空陣列回傳 0，讓沒有同組樣本的物品視為無偏離。 */
export function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}
