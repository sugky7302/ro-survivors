import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { monsterNames } from '@shared/lib/i18n/data/monster-names';

/**
 * 怪物名稱翻譯檢查（使用者 2026-12-08 回報）。
 * 列出 `entities/monster` 目錄（一般、擴充、金字塔）的每個怪物名稱，確認 zh-TW／ja／pt-BR 都有譯名：
 * 譯名可以來自各語系字典（`data/zh-tw.ts` 等）或 `data/monster-names.ts` 的補充表。
 * 之後新增怪物若忘記翻譯，這個測試就會失敗。
 */
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..');

function monsterNames_(): readonly string[] {
  const files = ['monsters.data.ts', 'expanded-monsters.data.ts', 'pyramid-monsters.data.ts'];
  const names: string[] = [];
  for (const file of files) {
    const source = readFileSync(path.join(repoRoot, 'src/entities/monster/model/data', file), 'utf8');
    for (const match of source.matchAll(/name:\s*["']([^"']+)["']/g)) names.push(match[1]!);
  }
  return [...new Set(names)];
}

function localeDictionaryKeys(file: string): Set<string> {
  const source = readFileSync(path.join(repoRoot, 'src/shared/lib/i18n/data', file), 'utf8');
  const keys = new Set<string>();
  for (const match of source.matchAll(/^\s*"((?:[^"\\]|\\.)*)":/gm)) keys.add(match[1]!.replace(/\\"/g, '"'));
  return keys;
}

describe('怪物名稱翻譯（5 語）', () => {
  const dictionaries = {
    'zh-TW': localeDictionaryKeys('zh-tw.ts'),
    ja: localeDictionaryKeys('ja.ts'),
    'pt-BR': localeDictionaryKeys('pt-br.ts'),
  } as const;

  it('每個怪物在 zh-TW／ja／pt-BR 都有譯名（字典或補充表）', () => {
    const names = monsterNames_();
    expect(names.length).toBeGreaterThan(100);
    const missing: string[] = [];
    for (const name of names) {
      for (const locale of ['zh-TW', 'ja', 'pt-BR'] as const) {
        const inDictionary = dictionaries[locale].has(name);
        const inTable = monsterNames[name]?.[locale] !== undefined;
        if (!inDictionary && !inTable) missing.push(`${locale}: ${name}`);
      }
    }
    expect(missing, `缺少譯名的怪物：\n${missing.join('\n')}`).toEqual([]);
  });

  it('補充表本身沒有空值', () => {
    for (const [name, locales] of Object.entries(monsterNames)) {
      for (const locale of ['zh-TW', 'ja', 'pt-BR'] as const) {
        expect(locales[locale], `${name} / ${locale}`).toBeTruthy();
      }
    }
  });
});
