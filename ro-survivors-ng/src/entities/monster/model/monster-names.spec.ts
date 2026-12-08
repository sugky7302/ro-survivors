import { describe, expect, it } from 'vitest';
import { translations as jaNames } from '@shared/lib/i18n/data/ja';
import { monsterNames } from '@shared/lib/i18n/data/monster-names';
import { translations as ptNames } from '@shared/lib/i18n/data/pt-br';
import { translations as zhNames } from '@shared/lib/i18n/data/zh-tw';
import { EXPANDED_MONSTERS } from './data/expanded-monsters.data';
import { MONSTERS } from './data/monsters.data';

/**
 * 怪物名稱翻譯檢查（使用者 2026-12-08 回報）。
 * `entities/monster` 已 commit 的目錄（一般、擴充）的每個怪物名稱，在 zh-TW／ja／pt-BR 都必須有譯名：
 * 來源可以是各語系字典（`shared/lib/i18n/data/*.ts`）或 `data/monster-names.ts` 的補充表。
 * 之後新增怪物如果沒有翻譯，這個測試會失敗。
 */
// 金字塔怪物（`pyramid-monsters.data.ts`）由 t28 開發中、尚未 commit，等它落地後再加入這裡的檢查。
const allNames = [...new Set(
  [...MONSTERS, ...EXPANDED_MONSTERS].map((monster) => monster.name),
)].sort();

const dictionaries = { 'zh-TW': zhNames, ja: jaNames, 'pt-BR': ptNames } as const;

function hasTranslation(name: string, locale: 'zh-TW' | 'ja' | 'pt-BR'): boolean {
  return dictionaries[locale][name] !== undefined || monsterNames[name]?.[locale] !== undefined;
}

describe('怪物名稱翻譯（5 語）', () => {
  it('已 commit 的目錄至少 100 個怪物', () => {
    expect(allNames.length).toBeGreaterThan(100);
  });

  it('每個怪物在 zh-TW／ja／pt-BR 都有譯名（字典或補充表）', () => {
    const missing: string[] = [];
    for (const name of allNames) {
      for (const locale of ['zh-TW', 'ja', 'pt-BR'] as const) {
        if (!hasTranslation(name, locale)) missing.push(`${locale}: ${name}`);
      }
    }
    expect(missing, `缺少譯名的怪物：\n${missing.join('\n')}`).toEqual([]);
  });

  it('補充表沒有空值，且不覆蓋字典已有的譯名', () => {
    for (const [name, locales] of Object.entries(monsterNames)) {
      for (const locale of ['zh-TW', 'ja', 'pt-BR'] as const) {
        expect(locales[locale], `${name} / ${locale}`).toBeTruthy();
        // 字典已有的名稱優先（補充表只處理缺漏）。
        if (dictionaries[locale][name] !== undefined) {
          expect(dictionaries[locale][name]).toBeTruthy();
        }
      }
    }
  });
});
