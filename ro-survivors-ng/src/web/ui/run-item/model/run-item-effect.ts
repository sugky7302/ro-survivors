import { formatSignedStatValue, type Locale, type Translator } from '@web/adapters/locale';
import type { ChestItemEffect, NumericChestItemEffect } from '@game/items';

/** 用目前語系格式化帶正負號的效果值。百分比以百分點傳入。 */
export function formatRunItemEffectValue(effect: NumericChestItemEffect, value: number, locale: Locale): string {
  return formatSignedStatValue(value, locale, effect.unit, 2);
}

/** 一次代入已格式化的數值，讓各語系自行安排效果名稱與數字的順序。 */
export function formatRunItemEffectText(effect: ChestItemEffect, translate: Translator, value?: string): string {
  return translate(`global.runItemEffect.${effect.kind}.text`, value === undefined ? undefined : { value });
}

/** 顯示寶箱效果的區間。單一效果提供完整品質值時，依序顯示各品質。 */
export function chestItemEffectRange(effects: readonly ChestItemEffect[], translate: Translator, locale: Locale): string {
  const effect = effects[0];
  if (effects.length === 1 && effect && effect.kind !== 'halfSlowAndCurse' && effect.qualityPoints) {
    const qualityValues = effect.qualityPoints.map((value) => formatRunItemEffectValue(effect, value, locale));
    return formatRunItemEffectText(effect, translate, qualityValues.join(' / '));
  }
  /** 在範圍兩端選取各效果的數值。 */
  const format = (edge: 'min' | 'max'): string => effects
    .map((effect) => formatRunItemEffectText(effect, translate, effect.kind === 'halfSlowAndCurse'
      ? undefined : formatRunItemEffectValue(effect, effect[edge], locale)))
    .join(' · ');
  return format('min') + ' → ' + format('max');
}
