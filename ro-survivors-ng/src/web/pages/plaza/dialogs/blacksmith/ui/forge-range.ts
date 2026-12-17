/** 去掉上限數值前重複的詞綴名稱，例如「火 傷害 +8% ~ 火 傷害 +10%」變成「火 傷害 +8% ~ +10%」。 */
export function compactRange(low: string, high: string, join: (min: string, max: string) => string): string {
  if (low === high) return low;
  const cut = low.search(/[+\-\d]/);
  const name = cut > 0 ? low.slice(0, cut) : '';
  return join(low, name && high.startsWith(name) ? high.slice(name.length) : high);
}
