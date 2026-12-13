import { localeFixtureTranslator, useLocaleFixtures } from '@web/adapters/locale/testing';
import type { TranslateService, TranslationArgs } from '@web/adapters/locale';
import { battleChatSkill } from './battle-chat-log';

import { expect, it } from 'vitest';

useLocaleFixtures();

/** 以正式譯文建立 battleChatSkill 需要的翻譯介面。 */
function translator(locale: 'zh-TW' | 'en'): TranslateService {
  const translate = localeFixtureTranslator(locale);
  return { translate: (key: string, args?: TranslationArgs) => translate(key, args) } as unknown as TranslateService;
}

it('戰鬥頻道以普攻顯示名稱取代內部識別字 atk_rod', () => {
  const zh = translator('zh-TW');
  expect(battleChatSkill(zh, 'atk_rod')).toBe('攻擊：法杖');
  expect(battleChatSkill(zh, 'atk_sword')).toBe('攻擊：劍');
  expect(battleChatSkill(zh, 'firebolt')).toBe('火箭術');

  const en = translator('en');
  expect(battleChatSkill(en, 'atk_rod')).toBe('Attack: Rod');
  expect(battleChatSkill(en, 'firebolt')).toBe('Fire Bolt');
});
