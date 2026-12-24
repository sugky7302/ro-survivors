import { computeRefinedBaseStats, getGearStatEffects } from '@game/equipment';
import type { GearInstance } from '@game/inventory';
import { fixedAffixCount, formatGearStatEffect, gearAffixOrder } from '@web/ui/item';

/** 基礎攻防優先，再依產生增益或損失的裝備區分固定與隨機詞綴。 */
function orderedStats(keys: string[], gear: GearInstance | null): string[] {
  const base = ['ATK', 'MATK', 'DEF'];
  if (!gear) return keys;
  const fixed = new Set(getGearStatEffects({
    ...gear, affixes: gear.affixes?.slice(0, fixedAffixCount(gear)),
  }).map(effect => String(effect.stat)));
  /** 合併同屬性後仍保留固定欄的顯示優先權。 */
  const group = (key: string) => base.includes(key) ? base.indexOf(key) : fixed.has(key) ? 3 : 4;
  return keys.sort((a, b) => group(a) - group(b) || gearAffixOrder(a) - gearAffixOrder(b));
}

/** 加總精煉後的基礎攻防與詞條效果，保留完整精度供差值判斷。 */
export function gearStatTotals(gear: GearInstance | null): Map<string, number> {
  const totals = new Map<string, number>();
  if (!gear) return totals;
  const base = computeRefinedBaseStats(gear);
  if (base.atk) totals.set('ATK', base.atk);
  if (base.matk) totals.set('MATK', base.matk);
  if (base.def) totals.set('DEF', base.def);
  for (const { stat, value } of getGearStatEffects(gear)) {
    if (Number.isFinite(value) && value !== 0) totals.set(stat, (totals.get(stat) ?? 0) + value);
  }
  return totals;
}

/** 加總候選與現有裝備的同類屬性，依增減方向提供已翻譯的差值。 */
export function compareGearStats(cur: GearInstance | null, candidate: GearInstance, translate: (key: string) => string) {
  /** 基礎攻防沿用整數格式，詞綴差值以實際效果的單位顯示。 */
  const formatDelta = (key: string, absVal: number): string => key.toUpperCase() === key
    ? `+${Math.round(absVal)} ${key}`
    : formatGearStatEffect(key, absVal, translate);
  const curMap = gearStatTotals(cur);
  const nextMap = gearStatTotals(candidate);
  const keys = new Set([...curMap.keys(), ...nextMap.keys()]);
  const gain: string[] = [];
  const lose: string[] = [];
  /** 先用未取整的數值計算差額，避免不同來源的同一效果重複列出。 */
  const difference = (key: string) => (nextMap.get(key) ?? 0) - (curMap.get(key) ?? 0);
  for (const key of keys) {
    const diff = difference(key);
    if (Math.abs(diff) < 1e-6) continue;
    (diff > 0 ? gain : lose).push(key);
  }
  return {
    gain: orderedStats(gain, candidate).map(key => formatDelta(key, difference(key))),
    lose: orderedStats(lose, cur).map(key => formatDelta(key, -difference(key))),
  };
}
