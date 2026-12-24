/** 配對升階前後詞綴所需的欄位。 */
interface PairedAffix {
  readonly stat: string;
  readonly skill?: string;
  readonly value: number;
}

/** 升階前後的一列詞綴。沒有 `before` 代表此次新增。 */
export interface AffixChange<T extends PairedAffix> {
  readonly before?: T;
  readonly after: T;
  readonly raised: boolean;
}

/**
 * 依升階前的順序配對實際結果。同一屬性可重複出現，每條結果只配對一次。
 * 升階會改變詞綴欄位的順序，因此不可用索引配對。
 */
export function pairUpgradedAffixes<T extends PairedAffix>(
  before: readonly T[], after: readonly T[],
): AffixChange<T>[] {
  const rest = [...after];
  const kept: AffixChange<T>[] = [];
  for (const old of before) {
    const at = rest.findIndex(affix => affix.stat === old.stat && affix.skill === old.skill);
    if (at < 0) continue;
    const [next] = rest.splice(at, 1);
    kept.push({ before: old, after: next!, raised: next!.value > old.value });
  }
  return [...kept, ...rest.map(affix => ({ after: affix, raised: true }))];
}
