import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { describe, expect, it } from 'vitest';
import { hasUnreadNews, loadNews, markNewsRead } from './changelog';

useLocaleFixtures();

describe('新聞日誌', () => {
  it('B6 三語發布說明反映單機儲存與第三方素材，日文和葡文回退英文', async () => {
    const [es, en, zh, ja, pt] = await Promise.all([
      loadNews('es'),
      loadNews('en'),
      loadNews('zh-TW'),
      loadNews('ja'),
      loadNews('pt-BR'),
    ]);
    for (const notes of [es, en, zh]) {
      expect(notes).toHaveLength(50);
      expect(notes.slice(0, 5).map(({ series, tab }) => [series, tab])).toEqual([
        ['ng', '0.5.0'], ['ng', '0.4.0'], ['ng', '0.3.0'], ['ng', '0.2.0'], ['ng', '0.1.0'],
      ]);
      expect(notes.slice(5).every(({ series }) => series === 'original')).toBe(true);
    }
    expect(es[0].title).toBe('0.5.0 — 22 de diciembre de 2026');
    expect(en[0].title).toContain('December 22, 2026');
    expect(zh[0].title).toContain('2026 年 12 月 22 日');
    expect(es.slice(5, 8).map(({ tab }) => tab)).toEqual(['1.3.0', '1.2.0', '1.1.0']);
    expect(en[5].html).toContain('<h3>Version highlights</h3>');
    expect(zh[5].html).toContain('<h3>版本更新內容</h3>');
    expect(es[8].html).toMatch(/navegador guarda.*recursos de terceros/i);
    expect(en[8].html).toMatch(/browser stores progress.*Third-party assets/);
    expect(zh[8].html).toMatch(/瀏覽器.*遊戲進度.*第三方素材/);
    // ja、pt-BR 沒有原作公告資料，沿用英文（新版既有慣例）；單機版公告是新的陣列副本，比對內容相等。
    expect(ja).toEqual(en);
    expect(pt).toEqual(en);
  });

  it('以公告版本記錄已讀，跨語系共用', () => {
    const data = new Map([['ro-survivors.news-seen', '1.3.0']]);
    const storage = {
      keys: () => [...data.keys()],
      read: (key: string) => data.get(key) ?? null,
      write: (key: string, value: string) => {
        data.set(key, value);
      },
      remove: (key: string) => {
        data.delete(key);
      },
    };
    expect(hasUnreadNews(storage)).toBe(true);
    markNewsRead(storage);
    expect(data.get('ro-survivors.news-seen')).toBe('ng-0.5.0-original-1.3.0');
    expect(hasUnreadNews(storage)).toBe(false);
  });
});
