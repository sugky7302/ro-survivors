import { MonsterTier } from '../monsters/monster.constants';
import type { RuntimeMonster } from '../spawning/runtime-monster';
import type { BattleBossResult, BattleOutcome } from './battle-summary';

/** 結算判斷首領進度所需的最小怪物欄位。 */
type BossCandidate = Pick<RuntimeMonster, 'defId' | 'def' | 'tier' | 'hp' | 'maxHp' | 'bornAtSec' | 'dead' | 'summonerId' | 'mvpSummon'>;

/**
 * 依結算原因分類本局結果。
 * 撤離優先於其他原因；勝利次之；玩家倒下為死亡；其餘（時限到或任務逾時）為逾時。
 */
export function classifyBattleOutcome(victory: boolean, aborted: boolean, playerDead: boolean): BattleOutcome {
  if (aborted) return 'retreat';
  if (victory) return 'victory';
  return playerDead ? 'death' : 'timeout';
}

/**
 * 從場上怪物挑出本局的主要首領，並換算剩餘血量與輸出差距。
 *
 * 優先選擇存活的 MVP，其次是小頭目；召喚物不計。沒有登場過的首領回傳 undefined。
 * `deadlineMs` 為關卡總時限，缺少時（無時限關卡）不計算通關所需 DPS。
 * 傷害以「最大 HP − 目前 HP」估算，首領回血時會低估實際輸出。
 */
export function buildBossResult(
  monsters: readonly BossCandidate[], elapsedMs: number, deadlineMs?: number,
): BattleBossResult | undefined {
  let boss: BossCandidate | undefined;
  for (const m of monsters) {
    if (m.dead || m.summonerId !== undefined || m.mvpSummon) continue;
    if (m.tier !== MonsterTier.Mvp && m.tier !== MonsterTier.Mini) continue;
    if (!boss || (m.tier === MonsterTier.Mvp && boss.tier !== MonsterTier.Mvp)
      || (m.tier === boss.tier && m.maxHp > boss.maxHp)) boss = m;
  }
  if (!boss || boss.maxHp <= 0) return undefined;
  const hp = Math.max(0, Math.min(boss.maxHp, boss.hp));
  const damageDealt = boss.maxHp - hp;
  const spawnMs = boss.bornAtSec * 1000;
  const engagedMs = Math.max(0, elapsedMs - spawnMs);
  const effectiveDps = engagedMs > 0 ? damageDealt * 1000 / engagedMs : 0;
  const windowMs = deadlineMs !== undefined ? deadlineMs - spawnMs : undefined;
  const requiredDps = windowMs !== undefined && windowMs > 0 ? boss.maxHp * 1000 / windowMs : undefined;
  return {
    defId: boss.defId,
    nameKey: boss.def.name,
    isMvp: boss.tier === MonsterTier.Mvp,
    hp: Math.round(hp),
    maxHp: Math.round(boss.maxHp),
    remainingRatio: hp / boss.maxHp,
    engagedMs: Math.round(engagedMs),
    effectiveDps: Math.round(effectiveDps),
    ...(requiredDps !== undefined && { requiredDps: Math.round(requiredDps) }),
  };
}
