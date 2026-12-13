/**
 * 戰鬥怪物擊殺統計與成就進度結算橋接純函式（E6 monsters 驗收補完）。
 * 對齊原作 bundle：
 * - `main-B5fPZH1M.js` `Co.killEnemy` @632945：`e.def.t3 || this.killsBy.set(e.def.id, ...)`
 * - `main-B5fPZH1M.js` `Rw(a, e)` @99212 與 `SI(a, e)` @100500：將 `killsBy`、`mvps`、`kills`、`win` 寫入成就進度
 * 不修改 `battle-simulator.ts`（純函式獨立提供給結算流程與模擬器後續接線）。
 */

import type { JobId } from '../jobs/job.constants';
import { settleAchievementRun } from '../achievements/achievement.rules';
import type { AchievementProgress, AchievementRun } from '../achievements/achievement.types';
import { MonsterTier } from '../monsters/monster.constants';
import { shouldCountMonsterKill } from '../monsters/monster-behaviors.rules';

import type { BattleSummary } from '../runtime/battle-summary';

export interface KillLedgerSnapshot {
  readonly kills: number;
  readonly bossKills: number;
  readonly killsByMonster: Readonly<Record<string, number>>;
  readonly mvpsDefeated: readonly string[];
}

/** 記錄單次怪物擊殺至本局帳本（排除 Tier 3 臨時圖騰／法師單位，對齊 `Co.killEnemy` @632945） */
export function recordMonsterKillToLedger(
  ledger: KillLedgerSnapshot,
  killed: { readonly defId: string; readonly tier: MonsterTier; readonly isT3Unit?: boolean },
): KillLedgerSnapshot {
  const kills = ledger.kills + 1;
  const bossKills = ledger.bossKills + (killed.tier !== MonsterTier.Normal ? 1 : 0);

  let killsByMonster = ledger.killsByMonster;
  if (shouldCountMonsterKill(killed.defId, killed.isT3Unit)) {
    killsByMonster = {
      ...ledger.killsByMonster,
      [killed.defId]: (ledger.killsByMonster[killed.defId] ?? 0) + 1,
    };
  }

  let mvpsDefeated = ledger.mvpsDefeated;
  if (killed.tier === MonsterTier.Mvp && !ledger.mvpsDefeated.includes(killed.defId)) {
    mvpsDefeated = [...ledger.mvpsDefeated, killed.defId];
  }

  return { kills, bossKills, killsByMonster, mvpsDefeated };
}

/** 將戰鬥結算摘要（BattleSummary）轉為 `@entities/achievement` 之 `AchievementRun`（對齊 `Rw` → `SI`） */
export function buildAchievementRunFromBattle(params: {
  readonly characterId: string;
  readonly jobId: JobId;
  readonly summary: Pick<BattleSummary, 'kills' | 'victory' | 'killsByMonster' | 'mvpsDefeated'>;
  readonly skipped?: boolean;
}): AchievementRun {
  const cleanKillsBy: Record<string, number> = {};
  for (const [defId, count] of Object.entries(params.summary.killsByMonster)) {
    if (shouldCountMonsterKill(defId) && count > 0) {
      cleanKillsBy[defId] = count;
    }
  }
  return {
    characterId: params.characterId,
    job: params.jobId,
    kills: params.summary.kills,
    win: params.summary.victory,
    skipped: params.skipped,
    killsBy: cleanKillsBy,
    mvps: [...params.summary.mvpsDefeated],
  };
}

/** 將單局戰鬥擊殺結算套用至帳號成就進度（回傳更新後之 AchievementProgress） */
export function applyBattleKillsToAchievements(
  progress: AchievementProgress,
  params: {
    readonly characterId: string;
    readonly jobId: JobId;
    readonly summary: Pick<BattleSummary, 'kills' | 'victory' | 'killsByMonster' | 'mvpsDefeated'>;
    readonly skipped?: boolean;
  },
): AchievementProgress {
  return settleAchievementRun(progress, buildAchievementRunFromBattle(params));
}
