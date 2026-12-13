import { describe, expect, it } from 'vitest';
import { normalizeAccountStash } from '../inventory/account-stash';
import { MS008_PRIZE_CARD, MS008_PRIZE_UNLOCK, grantMs008Prize } from './ms008-prize';

describe('Ms008 特殊副本獎品', () => {
  it('首次通關寫入帳號解鎖並發放一張 Baphomet Card', () => {
    const stash = normalizeAccountStash({ cards: { 4001: 2 }, unlocks: ['other'] });
    const first = grantMs008Prize(stash, { id: 'hero' });
    expect(first.result).toBe('sent');
    expect(first.stash.unlocks).toEqual(['other', MS008_PRIZE_UNLOCK]);
    expect(first.stash.cards).toEqual({ 4001: 2, [MS008_PRIZE_CARD]: 1 });
    // 原庫存不被改寫，呼叫端必須保存回傳結果。
    expect(stash.unlocks).toEqual(['other']);
    expect(grantMs008Prize(first.stash, { id: 'hero' }).result).toBe('had');
  });

  it('每個存檔限領一次，換角色或重複呼叫都不再發放', () => {
    let stash = normalizeAccountStash();
    stash = grantMs008Prize(stash, { id: 'first' }).stash;
    expect(grantMs008Prize(stash, { id: 'second' }).result).toBe('had');
    expect(grantMs008Prize(stash, { id: 'first' }).result).toBe('had');
    expect(stash.cards[MS008_PRIZE_CARD]).toBe(1);
    expect(stash.unlocks.filter((id) => id === MS008_PRIZE_UNLOCK)).toHaveLength(1);
  });

  it('開發角色與缺少角色時不發放', () => {
    for (const character of [{ id: 'dev' }, { id: 'x', dev: true }, null, undefined]) {
      const stash = normalizeAccountStash();
      const result = grantMs008Prize(stash, character);
      expect(result.result).toBe('skip');
      expect(result.stash).toBe(stash);
    }
  });

  it('讀回序列化後的存檔仍保留領取狀態', () => {
    const stash = grantMs008Prize(normalizeAccountStash(), { id: 'hero' }).stash;
    const reloaded = normalizeAccountStash(JSON.parse(JSON.stringify(stash)));
    expect(reloaded.unlocks).toContain(MS008_PRIZE_UNLOCK);
    expect(grantMs008Prize(reloaded, { id: 'hero' }).result).toBe('had');
  });
});
