import type { BattleState } from '../../runtime/battle-state';
import type { BattleInitConfig } from '../../runtime/battle-init';
import type { BattleSimulator } from '../../runtime/simulator';
import type { BattleMonsterState } from '../../monsters/monster-state';
import { MonsterTier } from '../../monsters/monster.constants';
import { cloneRunData } from '../../saves/clone-run-data';
import type { RunSnapshotV1 } from '../../saves/run-session/run-snapshot';

/** 首領登場當下的戰鬥快照。只存在記憶體，不寫入存檔也不影響正式進度。 */
export interface BossPracticeCapture {
  readonly stageId: string;
  readonly bossDefId: string;
  readonly bossName: string;
  readonly bossMaxHp: number;
  /** 快照取得時的關卡時間。 */
  readonly capturedAtMs: number;
  /** 開局時的入場設定複本，含技能、天賦、裝備與難度。 */
  readonly config: BattleInitConfig;
  /** 首領登場時的完整局內狀態：玩家、怪物、增益、戰場條件。 */
  readonly snapshot: RunSnapshotV1;
}

/** 練習結果。逾時與死亡分開，讓玩家知道為什麼沒打贏。 */
export const BossPracticeOutcome = { Victory: 'victory', Dead: 'dead', Timeout: 'timeout' } as const;
export type BossPracticeOutcome = (typeof BossPracticeOutcome)[keyof typeof BossPracticeOutcome];

export interface BossPracticeResult {
  readonly outcome: BossPracticeOutcome;
  /** 首領剩餘血量比例，0 到 1。 */
  readonly bossHpRatio: number;
  /** 本次練習經過的秒數。 */
  readonly elapsedSec: number;
  /** 本次練習對首領造成的有效傷害。 */
  readonly bossDamage: number;
  /** 本次練習的首領平均輸出（每秒）。 */
  readonly bossDps: number;
}

/** 首領血量剛出現時才算「登場當下」，續玩時已被打過的不取快照。 */
const FRESH_HP_RATIO = 0.999;

/** 找出剛登場、血量全滿的 MVP。 */
export function findFreshMvp(state: BattleState): BattleMonsterState | undefined {
  return state.monsters.find(({ tier, hp, maxHp }) =>
    tier === MonsterTier.Mvp && hp > 0 && maxHp > 0 && hp / maxHp >= FRESH_HP_RATIO);
}

/** 取得首領練習快照。局內沒有新登場的 MVP 時回傳 undefined。 */
export function captureBossPractice(
  simulator: Pick<BattleSimulator, 'toSnapshot'>, state: BattleState, config: BattleInitConfig,
): BossPracticeCapture | undefined {
  const boss = findFreshMvp(state);
  if (!boss) return undefined;
  return {
    stageId: config.stageId,
    bossDefId: boss.defId,
    bossName: boss.name,
    bossMaxHp: boss.maxHp,
    capturedAtMs: state.wave.elapsedMs,
    // 練習會反覆重打，入場設定與快照各自複製，避免練習中的修改回流。
    config: cloneRunData(config),
    snapshot: cloneRunData(simulator.toSnapshot()),
  };
}

/** 練習局的有效首領：同一個 defId 的存活 MVP。 */
export function practiceBoss(state: BattleState, capture: Pick<BossPracticeCapture, 'bossDefId'>) {
  return state.monsters.find(({ defId, hp }) => defId === capture.bossDefId && hp > 0);
}

/** 由練習局的最後狀態整理結果。`lastRatio` 是結束前最後一次看到的首領血量比例。 */
export function resolveBossPracticeResult(
  state: BattleState, capture: BossPracticeCapture, lastRatio: number,
): BossPracticeResult | undefined {
  const { summary } = state;
  if (!summary) return undefined;
  const outcome: BossPracticeOutcome = summary.victory ? BossPracticeOutcome.Victory
    : state.player.hp <= 0 ? BossPracticeOutcome.Dead : BossPracticeOutcome.Timeout;
  const bossHpRatio = outcome === BossPracticeOutcome.Victory ? 0 : Math.min(1, Math.max(0, lastRatio));
  const elapsedSec = Math.max(0, (summary.elapsedMs - capture.capturedAtMs) / 1000);
  const bossDamage = Math.round(capture.bossMaxHp * (1 - bossHpRatio));
  return { outcome, bossHpRatio, elapsedSec, bossDamage, bossDps: elapsedSec > 0 ? bossDamage / elapsedSec : 0 };
}
