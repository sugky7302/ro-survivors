import { useLocaleFixtures } from '@shared/lib/i18n/testing';
import { describe, expect, it } from 'vitest';
import { hasUnreadNews, latestStandaloneRelease, loadNews, markNewsRead } from './changelog';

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
    // 45 = 單機版 1.3.0、1.2.0、1.1.0 三則公告 + 原有的 42 則（單機版說明 + 原作版本）。
    expect(es).toHaveLength(45);
    expect(en).toHaveLength(45);
    expect(zh).toHaveLength(45);
    expect(es[0].title).toBe('1.3.0 — 8 de diciembre de 2026');
    expect(es[1].title).toBe('1.2.0 — 7 de diciembre de 2026');
    expect(es[2].title).toBe('1.1.0 — 6 de diciembre de 2026');
    expect(en[0].title).toContain('December 8, 2026');
    expect(zh[0].title).toContain('2026 年 12 月 8 日');
    expect(es[3].html).toMatch(/navegador guarda.*recursos de terceros/i);
    expect(en[3].html).toMatch(/browser stores progress.*Third-party assets/);
    expect(zh[3].html).toMatch(/瀏覽器.*遊戲進度.*第三方素材/);
    // ja、pt-BR 沒有原作公告資料，沿用英文（新版既有慣例）；單機版公告是新的陣列副本，比對內容相等。
    expect(ja).toEqual(en);
    expect(pt).toEqual(en);
  });

  it('A2 最新公告依語系回傳英文或繁中內容，日文與葡文回退英文', () => {
    const en = latestStandaloneRelease('en');
    const zh = latestStandaloneRelease('zh-TW');
    expect(en).not.toBeNull();
    expect(zh).not.toBeNull();
    expect(en!.changes.map((entry) => entry.topic + entry.text).join(' '))
      .not.toEqual(zh!.changes.map((entry) => entry.topic + entry.text).join(' '));
    expect(latestStandaloneRelease('ja')).toEqual(en);
    expect(latestStandaloneRelease('pt-BR')).toEqual(en);
  });

  it('以公告版本記錄已讀，跨語系共用', () => {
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
    expect(data.get('ro-survivors.news-seen')).toBe('1.3.0');
    expect(hasUnreadNews(storage)).toBe(false);
  });
});
