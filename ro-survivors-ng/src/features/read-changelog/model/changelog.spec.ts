import { useLocaleFixtures } from '@shared/lib/i18n/testing';
import { describe, expect, it } from 'vitest';
import { hasUnreadNews, latestNgRelease, loadNews, markNewsRead } from './changelog';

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
      expect(notes).toHaveLength(49);
      expect(notes.slice(0, 4).map(({ series, tab }) => [series, tab])).toEqual([
        ['ng', '0.4.0'], ['ng', '0.3.0'], ['ng', '0.2.0'], ['ng', '0.1.0'],
      ]);
      expect(notes.slice(4).every(({ series }) => series === 'original')).toBe(true);
    }
    expect(es[0].title).toBe('0.4.0 — 9 de diciembre de 2026');
    expect(en[0].title).toContain('December 9, 2026');
    expect(zh[0].title).toContain('2026 年 12 月 9 日');
    expect(es.slice(4, 7).map(({ tab }) => tab)).toEqual(['1.3.0', '1.2.0', '1.1.0']);
    expect(en[4].html).toContain('<h3>Version highlights</h3>');
    expect(zh[4].html).toContain('<h3>版本更新內容</h3>');
    expect(es[7].html).toMatch(/navegador guarda.*recursos de terceros/i);
    expect(en[7].html).toMatch(/browser stores progress.*Third-party assets/);
    expect(zh[7].html).toMatch(/瀏覽器.*遊戲進度.*第三方素材/);
    // ja、pt-BR 沒有原作公告資料，沿用英文（新版既有慣例）；單機版公告是新的陣列副本，比對內容相等。
    expect(ja).toEqual(en);
    expect(pt).toEqual(en);
  });

  it('A2 最新公告依語系回傳英文或繁中內容，日文與葡文回退英文', () => {
    const en = latestNgRelease('en');
    const zh = latestNgRelease('zh-TW');
    expect(en).not.toBeNull();
    expect(zh).not.toBeNull();
    expect(en!.changes.map((entry) => entry.topic + entry.text).join(' '))
      .not.toEqual(zh!.changes.map((entry) => entry.topic + entry.text).join(' '));
    expect(en?.version).toBe('0.4.0');
    expect(latestNgRelease('ja')).toEqual(en);
    expect(latestNgRelease('pt-BR')).toEqual(en);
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
    expect(data.get('ro-survivors.news-seen')).toBe('ng-0.4.0-original-1.3.0');
    expect(hasUnreadNews(storage)).toBe(false);
  });
});
