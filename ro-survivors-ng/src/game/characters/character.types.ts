import type { AdvancedJob } from './advancement';
import type { JobId } from '../jobs';
import type { PersonalCosmeticSelection } from '../cosmetics/personal-selection.types';

/** 角色公開介面沿用的職業識別碼型別。 */
export type CharacterJobId = JobId;
/** 角色可配置的六種基礎素質。 */
export const PrimaryStat = {
  Str: 'str',
  Agi: 'agi',
  Vit: 'vit',
  Int: 'int',
  Dex: 'dex',
  Luk: 'luk',
} as const;
/** 由 PrimaryStat 常數取得可用值。 */
export type PrimaryStat = (typeof PrimaryStat)[keyof typeof PrimaryStat];
/** 保存六項已分配的基礎素質，不含裝備或局內加成。 */
export type CharacterStats = Readonly<Record<PrimaryStat, number>>;

/** 基礎外觀與可選的本機造型。 */
export interface CharacterLook {
  readonly gender: 'm' | 'f';
  readonly hair: number;
  readonly hairColor: number;
  readonly cloth: number;
  readonly personal?: PersonalCosmeticSelection;
}

/** 保存跨局最佳成績及累計出征統計。 */
export interface CharacterRecord {
  readonly bestTime: number;
  readonly bestLevel: number;
  readonly bestKills: number;
  readonly totalKills: number;
  readonly runs: number;
  readonly wins: number;
  readonly totalTime?: number;
}

/** 建立角色前的輸入，須先通過姓名、職業與欄位驗證。 */
export interface CharacterDraft {
  readonly name: string;
  readonly slot: number;
  readonly job: JobId;
  readonly look: CharacterLook;
  readonly stats: CharacterStats;
}

/** 描述舊版角色內嵌的裝備資料，供匯入及遷移使用。 */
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
  readonly baseJob: JobId;
  readonly baseJobLevel: number;
  readonly baseJobExp: number;
}

/** 保存角色的完整跨職業配點，不包含裝備或局內已選卡片。 */
export interface TalentLoadout {
  readonly name: string;
  readonly talents: Readonly<Record<string, number>>;
}

/** 原作 v1 的角色存檔，亦接受遷移前以 `promotion` 標示二轉的記錄。 */
export interface CharacterV1 {
  readonly talentLoadouts?: readonly TalentLoadout[];
  readonly expedition?: import('../equipment/loadouts/expedition').ExpeditionSelection;
  readonly id: string;
  readonly name: string;
  readonly job: JobId | 'novice';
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
  readonly promotion?: JobId;
  readonly standalonePromotion?: StandalonePromotion;
  /** 試煉獎勵入庫後寫入的標記。原作相容匯出會省略此欄位。 */
  readonly promotionTrialClaimed?: true;
  readonly pet?: string;
  /** 保存舊角色的專精資料，不限制技能、天賦或新局倍率。 */
  readonly spec?: number;
  readonly secondarySpec?: number;
  readonly advancedJob?: AdvancedJob;
  readonly glastRescued?: boolean;
  readonly stagesCleared?: readonly string[];
  /** 保留轉換前已通過的關卡裝備分數門檻。 */
  readonly forgeStageEligibility?: readonly string[];
  /** 遷移時已可入場的關卡。空值陣列表示已處理或角色是在新版建立。 */
  readonly legacyStageGearAccess?: readonly string[];
  readonly mvpsDefeated?: readonly string[];
  readonly inventory?: readonly LegacyEquipmentV1[];
  readonly cards?: Readonly<Record<number, number>>;
  readonly [key: string]: unknown;
}

/** 表示已補齊成長資料的角色，可供出征與角色面板共用。 */
export interface Character extends CharacterV1 {
  readonly job: JobId;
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
