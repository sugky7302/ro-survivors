import { describe, expect, it } from 'vitest';
import { normalizeAccountStash } from '../inventory/account-stash';
import { grantWeeklyForgeDust } from './forge-dust-rewards';

describe('每週 T3 首通', () => {
  it('同帳號每週只領一次，週一臺北時間午夜重置', () => {
    const sunday = Date.parse('2026-12-13T23:59:59+08:00');
    const monday = Date.parse('2026-12-14T00:00:00+08:00');
    const stash = normalizeAccountStash({ forgeDust: 1 });
    const first = grantWeeklyForgeDust(stash, sunday);
    expect(first.forgeDust).toBe(3);
    expect(grantWeeklyForgeDust(first, sunday)).toBe(first);
    const next = grantWeeklyForgeDust(first, monday);
    expect(next.forgeDust).toBe(5);
    expect(grantWeeklyForgeDust(next, sunday)).toBe(next);
  });
});
