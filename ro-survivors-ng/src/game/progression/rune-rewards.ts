import type { AccountStash } from '../inventory/account-stash';
import { RUNES, type RuneId } from '../equipment/runes.catalog';

/** 各階級第一次勝利結算的碎片數。 */
const FRAGMENTS_BY_TIER: Readonly<Record<number, number>> = { 1: 2, 2: 3, 3: 5 };

/** 用結算識別碼產生固定分位。相同結算重試時仍取得同一枚符文。 */
function rewardUnit(id: string, seed: number): number {
  let hash = seed;
  for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  hash ^= hash >>> 16;
  return (hash >>> 0) / 0x100000000;
}

/** 合併勝利獎勵與冪等記錄。呼叫端必須保存同一份庫存結果。 */
export function grantRuneVictory(
  stash: AccountStash, runId: string, stage: string, tier: number, defeatedFinalBoss: boolean,
): AccountStash {
  const fragments = FRAGMENTS_BY_TIER[tier];
  if (!runId || !fragments || stash.runeRewardedRuns?.includes(runId)) return stash;
  const sources = (Object.keys(RUNES) as RuneId[]).filter((id) => RUNES[id].stage === stage);
  const reward = defeatedFinalBoss && sources.length > 0 && rewardUnit(runId, 2166136261) < 0.25
    ? sources[Math.floor(rewardUnit(runId, 3335557771) * sources.length)] : undefined;
  return {
    ...stash,
    runeRewardedRuns: [...(stash.runeRewardedRuns ?? []), runId],
    runeFragments: Math.min(Number.MAX_SAFE_INTEGER, (stash.runeFragments ?? 0) + fragments),
    ...(reward && {
      runes: { ...stash.runes, [reward]: Math.min(Number.MAX_SAFE_INTEGER, (stash.runes?.[reward] ?? 0) + 1) },
      runeCatalog: [...new Set([...(stash.runeCatalog ?? []), reward])],
    }),
  };
}
