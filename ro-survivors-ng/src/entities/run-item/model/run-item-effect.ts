import { formatSignedStatValue, type Locale, type Translator } from '@shared/lib/i18n';

/** 具有可累加數值的寶箱效果識別碼。 */
type NumericEffectKind =
  | 'regen'
  | 'haste'
  | 'maxHp'
  | 'armor'
  | 'area'
  | 'pickup'
  | 'zeny'
  | 'discovery'
  | 'moveSpeed'
  | 'castSpeed'
  | 'meleeReach'
  | 'damage'
  | 'crit'
  | 'critDamage'
  | 'dotDamage'
  | 'flee'
  | 'damageTaken'
  | 'regenRatio'
  | 'lifesteal'
  | 'doubleCast'
  | 'exp'
  | 'str'
  | 'agi'
  | 'vit'
  | 'int'
  | 'dex'
  | 'luk'
  | 'pierce'
  | 'pierceDamage'
  | 'fleeDamage'
  | 'statusResist'
  | 'statusDamageTaken'
  | 'elementDamageTaken'
  | 'lowHpHeal';

/** 能顯示原作區間及新版逐次取整加成的效果。 */
export interface NumericChestItemEffect {
  readonly kind: NumericEffectKind;
  readonly min: number;
  readonly max: number;
  readonly scale: number;
  /** 需要明列各品質的效果，依品質從低到高提供顯示值。 */
  readonly qualityPoints?: readonly number[];
  readonly unit?: 'percent' | 'meter';
}

/** 固定敘述獨立於數值，避免取整或插入升級箭頭。 */
export type ChestItemEffect = NumericChestItemEffect | { readonly kind: 'halfSlowAndCurse' };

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
