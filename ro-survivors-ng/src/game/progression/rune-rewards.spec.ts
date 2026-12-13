import { describe, expect, it } from 'vitest';
import { normalizeAccountStash } from '../inventory/account-stash';
import { grantRuneVictory } from './rune-rewards';

describe('勝利的符文獎勵', () => {
  it('碎片依階級發放，重讀存檔後相同識別碼仍不重發', () => {
    let stash = normalizeAccountStash();
    for (const tier of [1, 2, 3]) {
      stash = grantRuneVictory(stash, `run-${tier}`, 'prontera', tier, false);
    }
    const reloaded = normalizeAccountStash(JSON.parse(JSON.stringify(stash)));
    expect(reloaded.runeFragments).toBe(10);
    expect(grantRuneVictory(reloaded, 'run-3', 'prontera', 3, true)).toBe(reloaded);
    expect(reloaded.runes).toBeUndefined();
  });

  it('同一局重試得到相同符文，且只有來源關卡的最終頭目有成品機會', () => {
    const stash = normalizeAccountStash();
    let drops = 0;
    for (let i = 0; i < 1000; i++) {
      const id = `boss-run-${i}`;
      const result = grantRuneVictory(stash, id, 'prontera', 1, true);
      if (!result.runes) continue;
      drops++;
      expect(result.runeCatalog).toHaveLength(1);
      expect(Object.keys(result.runes)).toEqual(result.runeCatalog);
      expect(Object.keys(result.runes)[0]).toMatch(/^(poringGel|lunaticFur|thiefBugShell)$/);
      expect(grantRuneVictory(stash, id, 'prontera', 1, true)).toEqual(result);
      expect(grantRuneVictory(stash, id, 'other', 1, true).runes).toBeUndefined();
    }
    expect(drops).toBeGreaterThan(200);
    expect(drops).toBeLessThan(300);
  });
});
