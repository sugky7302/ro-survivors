/**
 * 去掉範圍中重複的詞綴名稱。
 * 名稱在前時省略上限的名稱，例如「火 傷害 +8% ～ +10%」。
 * 名稱在後時省略下限的名稱，例如「+5 ～ +6 AGI」。
 */
export function compactRange(low: string, high: string, join: (min: string, max: string) => string): string {
  if (low === high) return low;
  const cut = low.search(/[+\-\d]/);
  const name = cut > 0 ? low.slice(0, cut) : '';
  if (name && high.startsWith(name)) return join(low, high.slice(name.length));
  // 名稱本身含數字時無法判斷哪個數字是詞綴值，因此保留完整文字。
  const [, value, suffix] = /^([+-]?[\d.,]+%?)(\s\D+)$/u.exec(low) ?? [];
  return join(value && suffix && high.endsWith(suffix) ? value : low, high);
}
