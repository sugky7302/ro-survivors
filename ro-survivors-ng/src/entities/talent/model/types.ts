/**
 * 天賦樹實體型別定義。
 * 涵蓋全部 23 職業的天賦分支、1,494 個天賦節點與純配點規則。
 */

import type { JobId } from '@entities/job/@x/talent';

/** 職業天賦點數規則所需的職業識別碼與階級。 */
export interface TalentJobMeta {
  readonly id: JobId;
  readonly rank: 1 | 2;
  readonly base?: JobId;
}

/** 天賦分支定義（每個職業 3 條分支 0..2，對應 bundle dK / k） */
export interface TalentBranchDefinition {
  readonly index: 0 | 1 | 2;
  readonly name: string;
  readonly desc?: string;
  readonly color?: string;
  readonly icon?: string;
}

/** 天賦技能修飾（對應 bundle node.mod 的可序列化純資料部分） */
export interface TalentSkillMod {
  readonly skill: string;
  readonly per?: Readonly<Record<string, number>>;
  readonly flags?: readonly string[];
}

/** 天賦自動起始技能配置（對應 bundle node.start） */
export interface TalentStartSkill {
  readonly skill: string;
  readonly level: number;
}

/** 單一天賦節點靜態定義（對應 bundle Js / d） */
export interface TalentNodeDefinition {
  readonly id: string;
  readonly job: JobId;
  readonly branch: 0 | 1 | 2;
  readonly row: number;
  readonly col: number;
  readonly name: string;
  readonly icon: string;
  readonly maxRank: number;
  /** 各等級（1..maxRank）的正體中文說明文字 */
  readonly descriptions: readonly string[];
  readonly req?: string;
  readonly req2?: string;
  /** 互斥路線鍵值（如 'brandish_spear.a'；同前綴不同後綴互斥） */
  readonly path?: string;
  /** 習得的主動／被動技能 ID */
  readonly learn?: string;
  /** 武器類型限制（韓文原鍵名） */
  readonly weapons?: readonly string[];
  /** 是否要求裝備盾牌 */
  readonly needsShield?: boolean;
  /** 對應技能修飾資料 */
  readonly mod?: TalentSkillMod;
  /** 起始攜帶技能 */
  readonly start?: TalentStartSkill;
  /** 裝備武器條件統計標記 */
  readonly gearStatWeapons?: readonly string[];
  /** 等級 1 時的標準屬性增量（由 stat() 探測） */
  readonly statPerRank?: Readonly<Record<string, number>>;
  /** 非線性 stat() 時各等級完整屬性增量（1..maxRank） */
  readonly statByRank?: readonly Readonly<Record<string, number>>[];
  /** 擴充效果旗標（ext 欄位各等級數值） */
  readonly extKeys?: readonly string[];
}

/** 天賦配點表（talentId -> 已投資點數） */
export type TalentAllocationMap = Readonly<Record<string, number>>;

/** 專精重置結果（二轉單分支鎖定解除） */
export interface TalentSpecResetResult {
  readonly ok: boolean;
  readonly reason?: 'insufficient_kafra' | 'no_spec_to_reset';
  readonly kafraRemaining: number;
  readonly talents: Record<string, number>;
  readonly spec: undefined;
}
