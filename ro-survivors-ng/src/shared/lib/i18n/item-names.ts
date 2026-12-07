/**
 * 物品名稱查表：原作 `Op`（soul_linker 的 JL/YL/XL）只用於物品／卡片／寵物蛋／藥水素材名稱，
 * 與一般 S()/translate() 字典分開，避免蓋掉同鍵的其他文字（例如天賦分支 Asura/Katar）。
 * es 與 en 直接回傳英文原名；其他語系原作缺值時也回傳原文（`JL[t]??t` 語意）。
 */
import { expansionItemNames } from './data/expansion';
import { recoveredNames } from './data/recovered-names';
import type { Locale } from './locale';

type NameColumn = 'zh' | 'pt' | 'ja';

function columnOf(locale: Locale): NameColumn | null {
  if (locale === 'zh-TW') return 'zh';
  if (locale === 'pt-BR') return 'pt';
  if (locale === 'ja') return 'ja';
  return null;
}

/** 依語系回傳物品英文原名對應的在地化名稱；查不到或 es/en 時回傳原文。 */
export function lookupItemName(englishName: string, locale: Locale): string {
  const column = columnOf(locale);
  if (!column) return englishName;
  return recoveredNames[englishName]?.[column] ?? expansionItemNames[englishName]?.[column] ?? englishName;
}
