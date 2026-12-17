/** 局內道具的固定值屬性。其餘屬性以比例儲存。 */
const FLAT_RUN_ITEM_STATS = new Set([
  'str', 'agi', 'vit', 'int', 'dex', 'luk', 'armor', 'regen5', 'pickupRadius',
]);

/** 將每次取得的道具加成換成顯示單位，再合計點數。生命偷取保留百分點後兩位。 */
export function sumRunItemPoints(rolls: readonly number[], scale: number, kind?: string): number {
  const precision = kind === 'lifesteal' ? 100 : 1;
  return rolls.reduce((sum, roll) => sum + Math.round(roll * scale * precision + 1e-9), 0) / precision;
}

/** 合計道具對指定屬性的加成。以每瓶顯示的點數換算戰鬥比例。 */
export function runItemStatBonus(rolls: readonly number[], effect: { readonly key: string; readonly ratio: number }): number {
  const scale = FLAT_RUN_ITEM_STATS.has(effect.key) ? 1 : 100;
  return sumRunItemPoints(rolls, effect.ratio * scale, effect.key) / scale;
}
