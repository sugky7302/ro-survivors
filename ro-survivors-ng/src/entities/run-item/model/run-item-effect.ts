import { formatLocale, type Locale, type Translator } from '@shared/lib/i18n';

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
  readonly unit?: 'percent' | 'meter';
}

/** 固定敘述獨立於數值，避免取整或插入升級箭頭。 */
export type ChestItemEffect = NumericChestItemEffect | { readonly kind: 'halfSlowAndCurse' };

/** 用目前語系格式化帶正負號的效果值。百分比以百分點傳入。 */
export function formatRunItemEffectValue(effect: NumericChestItemEffect, value: number, locale: Locale): string {
  const options: Intl.NumberFormatOptions = { signDisplay: 'always', maximumFractionDigits: 2 };
  if (effect.unit === 'percent') {
    return new Intl.NumberFormat(formatLocale(locale, 'interface'), { ...options, style: 'percent' }).format(value / 100);
  }
  if (effect.unit === 'meter') {
    return new Intl.NumberFormat(formatLocale(locale, 'interface'), { ...options, style: 'unit', unit: 'meter' }).format(value);
  }
  return new Intl.NumberFormat(formatLocale(locale, 'interface'), options).format(value);
}

/** 一次代入已格式化的數值，讓各語系自行安排效果名稱與數字的順序。 */
export function formatRunItemEffectText(effect: ChestItemEffect, translate: Translator, value?: string): string {
  return translate(`global.runItemEffect.${effect.kind}.text`, value === undefined ? undefined : { value });
}

/** 用同一組效果定義向百科說明寶箱兩端的原作數值。 */
export function chestItemEffectRange(effects: readonly ChestItemEffect[], translate: Translator, locale: Locale): string {
  /** 在範圍兩端選取各效果的數值。 */
  const format = (edge: 'min' | 'max'): string => effects
    .map((effect) => formatRunItemEffectText(effect, translate, effect.kind === 'halfSlowAndCurse'
      ? undefined : formatRunItemEffectValue(effect, effect[edge], locale)))
    .join(' · ');
  return format('min') + ' → ' + format('max');
}
