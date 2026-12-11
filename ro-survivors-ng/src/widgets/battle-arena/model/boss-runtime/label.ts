import labels from '../../data/boss-attack-labels.json';

const keys: Readonly<Record<string, string>> = labels;

/** 依頭目招式識別碼取顯示 key。新招式直接供應領域 key。 */
export function bossAttackLabelKey(attackId: string): string {
  return Object.hasOwn(keys, attackId) ? keys[attackId] : attackId;
}
