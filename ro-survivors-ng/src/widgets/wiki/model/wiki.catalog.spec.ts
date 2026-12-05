import { describe, expect, it } from 'vitest';

import {
  WIKI_DATA_SNAPSHOT,
  WIKI_SECTIONS,
  evaluateWikiCalculator,
  filterWikiSections,
  normalizeWikiQuery,
} from '../index';

describe('widgets/wiki 目錄、搜尋與計算機純規則', () => {
  it('包含 20 個單機章節（含 jewels、不含 online）且引用完整實體目錄', () => {
    expect(WIKI_SECTIONS).toHaveLength(20);
    expect(WIKI_SECTIONS.some((s) => s.id === 'jewels')).toBe(true);
    expect(WIKI_SECTIONS.some((s) => (s.id as string) === 'online')).toBe(false);
    expect(WIKI_DATA_SNAPSHOT.equipmentList).toHaveLength(306);
    expect(WIKI_DATA_SNAPSHOT.cardList).toHaveLength(119);
    expect(WIKI_DATA_SNAPSHOT.stages).toHaveLength(12);
  });

  it('支援全形正規化與多關鍵字交集搜尋', () => {
    expect(normalizeWikiQuery('　ＴＩＥＲ 3　')).toBe('tier 3');
    const hits = filterWikiSections('tier 3 寶石');
    expect(hits.map((h) => h.id)).toContain('jewels');
  });

  it('evaluateWikiCalculator 正確計算攻防與減傷', () => {
    const res = evaluateWikiCalculator({
      str: 20,
      agi: 10,
      vit: 20,
      int: 15,
      dex: 10,
      luk: 10,
      gearAtk: 100,
      gearMatk: 50,
      gearDef: 70,
      jobRank: 1,
    });
    expect(res.meleeAtk).toBe(160);
    expect(res.matk).toBe(95);
    expect(res.maxHpBonus).toBe(240);
    // def = 70 + 10 = 80 -> DR = 80/(80+80) = 50%
    expect(res.drPct).toBe(50);
  });
});
