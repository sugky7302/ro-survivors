import { localeKeySegment } from '@web/adapters/locale';
import {
  JEWEL_BASIC_SKILL_PREFIX, JEWEL_FIXED_STAT_LABELS, JEWEL_UTILITY_LABELS, JewelColor, getJewelValue,
  parseJewelKey, type FixedJewelStatKey,
} from '@game/items';

/** 各寶石顏色的顯示翻譯 key。 */
export const JEWEL_COLOR_NAME_KEYS: Readonly<Record<JewelColor, string>> = {
  [JewelColor.Emerald]: 'equipment.sockets.color.emerald',
  [JewelColor.Ruby]: 'equipment.sockets.color.ruby',
  [JewelColor.Citrine]: 'equipment.sockets.color.citrine',
  [JewelColor.Topaz]: 'equipment.sockets.color.topaz',
  [JewelColor.Aquamarine]: 'equipment.sockets.color.aquamarine',
};

/** 顯示寶石顏色、作用目標及選用詞條。無效的寶石鍵原樣顯示。 */
export function formatJewelLabel(key: string, translate: (key: string) => string): string {
  const parsed = parseJewelKey(key);
  if (!parsed) return key;
  const stone = translate(JEWEL_COLOR_NAME_KEYS[parsed.color]);
  const fixedLabel = JEWEL_FIXED_STAT_LABELS[parsed.what as FixedJewelStatKey];
  const whatLabel =
    parsed.color === JewelColor.Ruby || parsed.color === JewelColor.Citrine
      ? translate(parsed.what.startsWith(JEWEL_BASIC_SKILL_PREFIX)
          ? 'equipment.affix.basic' : `skill.${localeKeySegment(parsed.what)}.name`)
      : fixedLabel ? translate(fixedLabel) : parsed.what;
  return parsed.util ? `${stone} · ${whatLabel} (${translate(JEWEL_UTILITY_LABELS[parsed.util])})` : `${stone} · ${whatLabel}`;
}

/** 顯示寶石的單手數值。百分比最多保留一位小數。 */
export function formatJewelValue(key: string): string {
  const parsed = parseJewelKey(key);
  if (!parsed) return '';
  const v = getJewelValue(parsed, 1);
  if (parsed.color === JewelColor.Emerald || parsed.what === 'hp' || parsed.what === 'regen') {
    return `+${v}`;
  }
  return `+${Math.round(v * 1000) / 10}%`;
}
