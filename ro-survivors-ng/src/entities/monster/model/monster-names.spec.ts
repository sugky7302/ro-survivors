import { describe, expect, it } from 'vitest';
import { loadTranslator, monsterNameKey } from '@shared/lib/i18n/catalog';
import { expansionTranslations } from '@shared/lib/i18n/data/expansion';
import { terms as jaTerms, translations as jaNames } from '@shared/lib/i18n/data/ja';
import { monsterNames } from '@shared/lib/i18n/data/monster-names';
import { terms as ptTerms, translations as ptNames } from '@shared/lib/i18n/data/pt-br';
import { terms as zhTerms, translations as zhNames } from '@shared/lib/i18n/data/zh-tw';
import { EXPANDED_MONSTERS } from './data/expanded-monsters.data';
import { MONSTERS } from './data/monsters.data';

import { PYRAMID_MONSTERS } from './data/pyramid-monsters.data';

/** 驗證原生、金字塔及擴充怪物目錄能透過實際載入的語系翻譯。 */
const allNames = [...new Set(
  [...MONSTERS, ...PYRAMID_MONSTERS, ...EXPANDED_MONSTERS].map((monster) => monster.name),
)].sort();

/** 葡萄牙文的部分怪物專名會保留原名。 */
const dictionaries = {
  'zh-TW': { names: zhNames, terms: zhTerms },
  ja: { names: jaNames, terms: jaTerms },
  'pt-BR': { names: ptNames, terms: ptTerms },
} as const;

describe('怪物名稱翻譯（5 語）', () => {
  it('已 commit 的目錄至少 100 個怪物', () => {
    expect(allNames.length).toBeGreaterThan(100);
  });

  it.each(['zh-TW', 'ja', 'pt-BR'] as const)('%s 載入每個怪物的譯名', async (locale) => {
    const translate = await loadTranslator(locale);
    const { names, terms } = dictionaries[locale];
    const missing = allNames.filter((name) => !(terms[name] ?? names[name] ?? monsterNames[name]?.[locale]));
    expect(missing).toEqual([]);
    for (const name of allNames) {
      const expected = terms[name] ?? expansionTranslations[name]?.[locale] ?? names[name] ?? monsterNames[name]?.[locale];
      expect(translate(monsterNameKey(name)), name).toBe(expected);
    }
  });

  it.each(['es', 'en'] as const)('%s 使用原作的怪物專名', async (locale) => {
    const translate = await loadTranslator(locale);
    for (const name of ['Fabre', 'Eclipse', 'Mastering', 'Mummy']) {
      expect(translate(monsterNameKey(name))).toBe(name);
    }
  });

  it('區分怪物藍瘋兔與技能日蝕', async () => {
    const translate = await loadTranslator('zh-TW');
    expect(translate(monsterNameKey('Eclipse'))).toBe('藍瘋兔');
    expect(translate('Eclipse')).toBe('日蝕');
  });
});
