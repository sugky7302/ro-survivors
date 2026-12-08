import type { CHARACTER_JOB_DATA } from './data/character-jobs.data';

export type CharacterJobId = (typeof CHARACTER_JOB_DATA)[number]['id'];
export type PrimaryStat = 'str' | 'agi' | 'vit' | 'int' | 'dex' | 'luk';
export type CharacterStats = Readonly<Record<PrimaryStat, number>>;

export interface CharacterLook {
  readonly gender: 'm' | 'f';
  readonly hair: number;
  readonly hairColor: number;
  readonly cloth: number;
}

export interface CharacterRecord {
  readonly bestTime: number;
  readonly bestLevel: number;
  readonly bestKills: number;
  readonly totalKills: number;
  readonly runs: number;
  readonly wins: number;
  readonly totalTime?: number;
}

export interface CharacterDraft {
  readonly name: string;
  readonly slot: number;
  readonly job: CharacterJobId;
  readonly look: CharacterLook;
  readonly stats: CharacterStats;
}

interface LegacyEquipmentV1 {
  readonly uid: string;
  readonly itemId: number;
  readonly cards: readonly (number | null)[];
  readonly affixes?: readonly unknown[];
  readonly jewels?: readonly unknown[];
  readonly [key: string]: unknown;
}

/** 原作單機版保存的一轉職業進度。二轉職業的經驗使用角色主欄位。 */
export interface StandalonePromotion {
  readonly version: 1;
  readonly baseJob: CharacterJobId;
  readonly baseJobLevel: number;
  readonly baseJobExp: number;
}

/** 原作 v1 的角色存檔，亦接受遷移前以 `promotion` 標示二轉的記錄。 */
export interface CharacterV1 {
  readonly id: string;
  readonly name: string;
  readonly job: CharacterJobId | 'novice';
  readonly slot: number;
  readonly look: CharacterLook;
  readonly record: Partial<CharacterRecord>;
  readonly createdAt?: number;
  readonly level?: number;
  readonly exp?: number;
  readonly jobLevel?: number;
  readonly jobExp?: number;
  readonly levelRules?: number;
  readonly stats?: Partial<CharacterStats>;
  readonly talents?: Readonly<Record<string, number>>;
  readonly equipped?: Readonly<Record<string, string>>;
  readonly starterGiven?: boolean;
  readonly promotion?: CharacterJobId;
  readonly standalonePromotion?: StandalonePromotion;
  readonly pet?: string;
  readonly spec?: number;
  readonly stagesCleared?: readonly string[];
  readonly mvpsDefeated?: readonly string[];
  readonly inventory?: readonly LegacyEquipmentV1[];
  readonly cards?: Readonly<Record<number, number>>;
  readonly [key: string]: unknown;
}

export interface Character extends CharacterV1 {
  readonly job: CharacterJobId;
  readonly level: number;
  readonly exp: number;
  readonly jobLevel: number;
  readonly jobExp: number;
  readonly levelRules: number;
  readonly stats: CharacterStats;
  readonly talents: Readonly<Record<string, number>>;
  readonly equipped: Readonly<Record<string, string>>;
  readonly record: CharacterRecord;
}
