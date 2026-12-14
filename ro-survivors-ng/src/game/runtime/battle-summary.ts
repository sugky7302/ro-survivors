import type { IncomingDamageSummary } from '../combat/incoming-damage-log';
import type { GearInstance } from '../inventory/account-stash';
import type { BattleEndlessSummary } from '../modes/endless-tower/endless-state';
import type { RunCheatState } from '../saves/run-session/run-snapshot';
import type { BattleSkillDamageEntry } from '../skills/skill-state';

/** 本局勝負結算摘要（供 pause-summary 與角色存檔結算使用）。 */
export interface BattleSummary {
  readonly cheat?: RunCheatState;
  readonly victory: boolean;
  readonly aborted: boolean;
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
