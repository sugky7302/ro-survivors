import type { IncomingDamageSummary } from '../combat/incoming-damage-log';
import type { GearInstance } from '../inventory/account-stash';
import type { BattleEndlessSummary } from '../modes/endless-tower/endless-state';
import type { RunCheatState } from '../saves/run-session/run-snapshot';
import type { BattleSkillDamageEntry } from '../skills/skill-state';

/** 本局結束原因：勝利、玩家倒下、時限到或任務逾時，以及主動撤離。 */
export const BattleOutcome = {
  Victory: 'victory',
  Death: 'death',
  Timeout: 'timeout',
  Retreat: 'retreat',
} as const;

/** 限制結算可記錄的結束原因。 */
export type BattleOutcome = (typeof BattleOutcome)[keyof typeof BattleOutcome];

/** 結算時仍存活的首領進度，供失敗原因與輸出差距顯示。 */
export interface BattleBossResult {
  readonly defId: string;
  /** 首領名稱的語系鍵。 */
  readonly nameKey: string;
  readonly isMvp: boolean;
  readonly hp: number;
  readonly maxHp: number;
  /** 剩餘血量比例 0..1。 */
  readonly remainingRatio: number;
  /** 首領登場至結算的毫秒數。 */
  readonly engagedMs: number;
  /** 首領登場後的平均有效輸出（每秒）。 */
  readonly effectiveDps: number;
  /** 在關卡時限內打倒首領所需的平均輸出（每秒）；無時限關卡省略。 */
  readonly requiredDps?: number;
}

/** 本局勝負結算摘要（供 pause-summary 與角色存檔結算使用）。 */
export interface BattleSummary {
  readonly cheat?: RunCheatState;
  readonly victory: boolean;
  readonly aborted: boolean;
  /** 結束原因；`victory` 與 `aborted` 仍保留給既有結算流程。 */
  readonly outcome: BattleOutcome;
  /** 失敗時仍存活的首領進度；沒有首領登場時省略。 */
  readonly boss?: BattleBossResult;
  readonly stageId: string;
  readonly elapsedMs: number;
  readonly levelReached: number;
  readonly kills: number;
  readonly bossKills: number;
  readonly bestCombo: number;
  readonly baseExpGained: number;
  readonly jobExpGained: number;
  /** 該局 Job 經驗受關卡衰減且四捨五入後為零時，記錄衰減門檻。 */
  readonly zeroJobExpStageCap?: { readonly level: number; readonly rank: 1 | 2 };
  /** 本局取得少量 Job 經驗，四捨五入後為零。 */
  readonly jobExpRoundedToZero?: true;
  readonly zenyEarned: number;
  readonly kafraEarned: number;
  readonly mvpsDefeated: readonly string[];
  readonly fieldRewards?: import('../loot/field-rewards').FieldRewards;
  readonly lootGear: readonly GearInstance[];
  readonly lootCards: readonly number[];
  readonly lootEggs: readonly number[];
  readonly lootJewels: readonly string[];
  readonly runBalls: readonly number[];
  readonly killsByMonster: Readonly<Record<string, number>>;
  readonly damageBySkill: readonly BattleSkillDamageEntry[];
  readonly incomingDamage?: IncomingDamageSummary;
  readonly endless?: BattleEndlessSummary;
}
