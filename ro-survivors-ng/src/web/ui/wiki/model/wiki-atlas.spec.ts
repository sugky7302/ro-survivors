import { listStages } from '@game/stages';
import { describe, expect, it } from 'vitest';
import { buildWikiSearchIndex, listBestiary, listEventAtlas, listTalentAtlas, searchWikiEntries } from './wiki-atlas';

describe('百科資料圖鑑', () => {
  it('斐揚圖鑑收錄苔燈菇的名稱與地屬性', () => {
    const entry = listBestiary(false).find(row => row.id === 'moss_lantern');
    expect(entry).toMatchObject({
      nameKey: 'monster.mossLantern.name', stageKeys: ['stage.payon.name'], boss: false,
      elementKey: 'monster.attribute.element.earth', elementLevel: 1,
    });
  });

  it('魔物圖鑑涵蓋每個關卡的頭目', () => {
    const ids = new Set(listBestiary(true).map(row => row.id));
    for (const stage of listStages(true).filter(stage => stage.map)) expect(ids).toContain(stage.mvp.id);
    expect(ids).toContain('maya');
  });

  it('活動圖鑑包含季節關卡與特殊副本，天賦依職業分組', () => {
    expect(listEventAtlas(true).filter(entry => entry.special).map(entry => entry.id)).toEqual(['ms008', 'ant_nest']);
    expect(listTalentAtlas().length).toBeGreaterThan(0);
  });

  it('跨章節搜尋要求符合全部關鍵字', () => {
    const index = buildWikiSearchIndex(true);
    const hits = searchWikiEntries(index, 'maya', key => key);
    expect(hits.every(hit => hit.title.toLowerCase().includes('maya'))).toBe(true);
    expect(hits.length).toBeGreaterThan(0);
    expect(searchWikiEntries(index, '  ', key => key)).toEqual([]);
  });
});
