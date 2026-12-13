import type { AccountStash } from '../inventory/account-stash';

const HOUR_MS = 3_600_000;
const WEEK_MS = 7 * 24 * HOUR_MS;
const TAIPEI_MONDAY_OFFSET_MS = (3 * 24 + 8) * HOUR_MS;

/** 每帳號每週第一次 T3 通關發 2 個粉塵，週一 00:00（臺北時間）換週。 */
export function grantWeeklyForgeDust(stash: AccountStash, timeMs: number): AccountStash {
  const week = Math.floor((timeMs + TAIPEI_MONDAY_OFFSET_MS) / WEEK_MS);
  if (!Number.isSafeInteger(week) || week < 0 || week <= (stash.forgeDustWeek ?? -1)) return stash;
  const forgeDust = Math.min(Number.MAX_SAFE_INTEGER, (stash.forgeDust ?? 0) + 2);
  return { ...stash, forgeDust, forgeDustWeek: week };
}
