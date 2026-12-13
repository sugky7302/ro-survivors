import type { AccountStash } from '../inventory/account-stash';

/** Ms008 特殊副本獎品的帳號解鎖鍵。每個存檔限領一次。 */
export const MS008_PRIZE_UNLOCK = 'ms008-prize';

/** Ms008 特殊副本獎品卡（Baphomet Card）。 */
export const MS008_PRIZE_CARD = 94147;

export const Ms008PrizeGrant = {
  Sent: 'sent',
  Had: 'had',
  Skip: 'skip',
} as const;

/** 獎品發放結果：首次發放、已領過、或不符合發放資格。 */
export type Ms008PrizeGrant = (typeof Ms008PrizeGrant)[keyof typeof Ms008PrizeGrant];

/**
 * 通關 Ms008 特殊副本後發放 Baphomet Card。
 * 每個存檔（帳號）限領一次，以帳號解鎖鍵避免重複；開發角色不發放。
 * 回傳新庫存與發放結果，呼叫端負責保存回傳的庫存。
 */
export function grantMs008Prize(
  stash: AccountStash,
  character: { readonly id: string; readonly dev?: unknown } | null | undefined,
): { readonly stash: AccountStash; readonly result: Ms008PrizeGrant } {
  if (!character || character.id === 'dev' || character.dev) return { stash, result: 'skip' };
  if (stash.unlocks.includes(MS008_PRIZE_UNLOCK)) return { stash, result: 'had' };
  return {
    stash: {
      ...stash,
      unlocks: [...stash.unlocks, MS008_PRIZE_UNLOCK],
      cards: {
        ...stash.cards,
        [MS008_PRIZE_CARD]: Math.min(Number.MAX_SAFE_INTEGER, (stash.cards[MS008_PRIZE_CARD] ?? 0) + 1),
      },
    },
    result: 'sent',
  };
}
