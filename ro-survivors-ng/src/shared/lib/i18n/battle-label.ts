import { formatTranslation, toNumberTemplate, type TranslationArgs, type Translator } from './catalog';
import { BATTLE_MONSTER_KEYS, BATTLE_NUMBER_KEYS, BATTLE_TEXT_KEYS } from './battle-label-keys';
import { isTranslationKey } from './key-catalog';
import type { Locale } from './locale';

/** 戰鬥使用的靜態資料與舊續玩快照仍可能儲存名稱。先轉成語系 key，再查詢譯文。 */
export function translateBattleLabel(
  source: string, translate: Translator, locale: Locale, args?: TranslationArgs,
): string {
  if (isTranslationKey(source)) return translate(source, args);
  const separator = source.indexOf('\u0004');
  const text = source.slice(separator + 1);
  const isMonsterName = source.startsWith('monster\u0004');
  const keys = isMonsterName ? BATTLE_MONSTER_KEYS : BATTLE_TEXT_KEYS;
  const original = isMonsterName ? text : source;
  if (Object.hasOwn(keys, original)) return translate(keys[original]!, args);

  const template = toNumberTemplate(text);
  if (template !== text && Object.hasOwn(BATTLE_NUMBER_KEYS, template)) {
    const decimalComma = locale === 'es' || locale === 'pt-BR';
    const numbers = (text.match(/\d+(?:,\d+)?/g) ?? []).map((value) => decimalComma ? value : value.replace(',', '.'));
    const values = Object.fromEntries(numbers.map((value, index) => [String(index), value]));
    return formatTranslation(translate(BATTLE_NUMBER_KEYS[template]!, values), args);
  }
  return formatTranslation(text, args);
}
