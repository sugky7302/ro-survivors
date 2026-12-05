import { describe, expect, it } from 'vitest';
import { hasUnreadNews, loadNews, markNewsRead } from './changelog';

describe('新聞日誌', () => {
  it('B6 三語發布說明反映單機儲存與第三方素材，日文和葡文回退英文', async () => {
    const [es, en, zh, ja, pt] = await Promise.all([
      loadNews('es'),
      loadNews('en'),
      loadNews('zh-TW'),
      loadNews('ja'),
      loadNews('pt-BR'),
    ]);
    expect(es).toHaveLength(42);
    expect(en).toHaveLength(42);
    expect(zh).toHaveLength(42);
    expect(en[1].title).toContain('December 1, 2026');
    expect(zh[1].title).toContain('2026 年 12 月 1 日');
    expect(es[0].html).toMatch(/navegador guarda.*recursos de terceros/i);
    expect(en[0].html).toMatch(/browser stores progress.*Third-party assets/);
    expect(zh[0].html).toMatch(/瀏覽器.*遊戲進度.*第三方素材/);
    expect(ja).toBe(en);
    expect(pt).toBe(en);
  });

  it('以原作 v3 雜湊記錄已讀，跨語系共用', () => {
    const data = new Map<string, string>();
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
    expect(data.get('ro-survivors.news-seen')).toBe('-565288353');
    expect(hasUnreadNews(storage)).toBe(false);
  });
});
