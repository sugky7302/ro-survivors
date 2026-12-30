import type { JobId } from '../jobs';
import type { PerkId } from './achievement-catalog.schema';

export type { AchievementCategory, AchievementDefinition, AchievementVariable, PerkId } from './achievement-catalog.schema';

/** 帳號共用的永久格數。實際技能與順序由各角色保存。 */
export interface RoomSlots {
  readonly designated: number;
  readonly banished: number;
}

/** 帳號成就與獎勵。染色接受舊版編號及原作名稱。 */
export interface AchievementProgress {
  readonly kills: Readonly<Record<string, number>>;
  readonly totalKills: number;
  readonly runs: number;
  readonly wins: number;
  readonly stages: readonly string[];
  readonly promotions: readonly string[];
  readonly jobs: readonly string[];
  readonly maxLevel: number;
  readonly maxJobLevel: number;
  readonly perks: Readonly<Partial<Record<PerkId, number>>>;
  readonly roomSlots?: RoomSlots;
  readonly trialRoomSlots?: RoomSlots;
  readonly perksOff: readonly string[];
  readonly seen: readonly string[];
  readonly dyes: readonly (number | string)[];
}

/** 成就計數所需的角色等級、歷史進度及場次紀錄。 */
export interface AchievementCharacter {
  readonly id: string;
  readonly dev?: unknown;
  readonly job: JobId | 'novice';
  readonly promotion?: JobId;
  readonly level: number;
  readonly jobLevel: number;
  readonly standalonePromotion?: { readonly baseJobLevel: number };
  readonly stagesCleared?: readonly string[];
  readonly mvpsDefeated?: readonly string[];
  readonly record: { readonly totalKills: number; readonly runs: number; readonly wins: number };
}

/** 可計入成就的非隱藏寵物及其中已達忠誠門檻的寵物。 */
export interface AchievementInputs {
  readonly pets: readonly string[];
  readonly loyalPets: readonly string[];
}

/** 一次結算的擊殺明細。首領列表補足未列入擊殺明細的首領。 */
export interface AchievementRun {
  readonly stage?: string;
  readonly cheated?: boolean;
  readonly characterId: string;
  readonly job: JobId;
  readonly kills: number;
  readonly win: boolean;
  readonly skipped?: boolean;
  readonly killsBy?: Readonly<Record<string, number>>;
  readonly mvps?: readonly string[];
}
