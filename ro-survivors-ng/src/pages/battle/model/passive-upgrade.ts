/** 被動技能各項屬性的累積加成。舊存檔使用稀有度倍率總和。 */
export type PassiveBonuses = Readonly<Record<string, number>>;
/** 暫停存檔所用的舊版倍率或現行加成。 */
export type PassiveProgress = number | PassiveBonuses;

/** 被動技能的固定值屬性。其餘屬性以比例儲存。 */
const FLAT_PASSIVE_STATS = new Set(['armor', 'extraProjectiles', 'maxHp', 'regenStill']);

/** 將舊存檔的倍率展開為屬性加成。 */
export function passiveBonuses(stats: PassiveBonuses, progress: PassiveProgress = 0): PassiveBonuses {
  if (typeof progress !== 'number') return progress;
  return Object.fromEntries(Object.entries(stats).map(([stat, perRank]) => [stat, perRank * progress]));
}

/** 依稀有度擲出整數固定值或整數百分點。 */
export function rollPassiveBonuses(stats: PassiveBonuses, multiplier: number): PassiveBonuses {
  return Object.fromEntries(Object.entries(stats).map(([stat, perRank]) => {
    const scale = FLAT_PASSIVE_STATS.has(stat) ? 1 : 100;
    const points = Math.round(Math.abs(perRank) * multiplier * scale + 1e-9);
    return [stat, Math.sign(perRank) * points / scale];
  }));
}
