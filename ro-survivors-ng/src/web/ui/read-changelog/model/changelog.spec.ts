import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { describe, expect, it } from 'vitest';
import { hasUnreadNews, loadNews, markNewsRead } from './changelog';

useLocaleFixtures();

describe('新聞日誌', () => {
  it('只列出本專案版本，三語各有原稿，日文和葡文回退英文', async () => {
    const [es, en, zh, ja, pt] = await Promise.all([
      loadNews('es'),
      loadNews('en'),
      loadNews('zh-TW'),
      loadNews('ja'),
      loadNews('pt-BR'),
    ]);
    for (const notes of [es, en, zh]) {
      expect(notes.map(({ tab }) => tab)).toEqual(['0.7.0', '0.6.0', '0.5.0', '0.4.0', '0.3.0', '0.2.0', '0.1.0']);
    }
    expect(es[0].title).toBe('0.7.0 — 31 de diciembre de 2026');
    expect(en[0].title).toContain('December 31, 2026');
    expect(zh[0].title).toContain('2026 年 12 月 31 日');
    expect(zh[0].html).toContain('每房 50 隻');
    expect(zh[0].html).toContain('稀有房入場收 10 z');
    expect(ja).toEqual(en);
    expect(pt).toEqual(en);
  });

  it('0.1.0 最上方以安全連結標示移植來源', async () => {
    const zh = await loadNews('zh-TW');
    expect(zh.at(-1)!.html).toMatch(
      /^<p>從 <a href="https:\/\/www\.ro-survivors\.com" target="_blank" rel="noopener noreferrer">www\.ro-survivors\.com<\/a> 移植<\/p><h3>/,
    );
    expect(zh[0].html).not.toContain('<a ');
  });

  it('以公告版本記錄已讀，跨語系共用', () => {
    const data = new Map([['ro-survivors.news-seen', 'ng-0.6.0']]);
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
    expect(data.get('ro-survivors.news-seen')).toBe('ng-0.7.0');
    expect(hasUnreadNews(storage)).toBe(false);
    data.set('ro-survivors.news-seen', 'ng-0.12.2');
    expect(hasUnreadNews(storage)).toBe(true);
  });
});
