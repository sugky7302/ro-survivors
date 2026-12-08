/**
 * 關卡實體型別定義。
 * 包含 12 個一般／季節關卡與劇情／特殊模式（sunken_story、endless、mvp_arena）之靜態資料與解鎖規則。
 * 不匯入其他 entity slice；怪物／裝備／職業皆以 ID 字串或數字參考。
 */

import type { JobId } from '@entities/job/@x/stage';
import type { BgmId } from '@shared/lib/audio';

/** 關卡階級（1..3） */
export type StageTier = 1 | 2 | 3;

/** 關卡波次設定（對應 bundle pt[id].waves） */
export interface StageWaveDefinition {
  readonly from: number;
  readonly to: number;
  readonly pool: readonly string[];
  readonly perSecond: number;
  readonly maxAlive: number;
}

/** 關卡頭目登場設定（Mini Boss 或 MVP） */
export interface StageBossSpawn {
  readonly id: string;
  readonly t?: number;
  /** 可選覆寫。保留同一個頭目 ID、招式和掉落。 */
  readonly stats?: {
    readonly level: number;
    readonly hp: number;
    readonly damage: number;
    readonly exp: number;
    readonly speed?: number;
    readonly lootRolls?: number;
  };
}

/** 關卡隱藏職業解鎖條件（若有） */
export interface StageSecretUnlock {
  readonly job: JobId;
}

/** 關卡選擇頁靜態定義（對應 bundle We 與 sn() 展開欄位） */
export interface StageDefinition {
  readonly id: string;
  readonly name: string;
  readonly place: string;
  readonly levels: string;
  readonly tier: StageTier;
  readonly gsMin: number;
  readonly jobLvMin?: number;
  readonly story?: string;
  readonly storyOnly?: boolean;
  readonly season?: boolean;
  readonly secret?: StageSecretUnlock;
  readonly expanded?: true;
  readonly prerequisiteStageId?: string;
  readonly description?: string;
  readonly bgm?: BgmId;
  /** 地圖起點，以碰撞格的欄、列表示。 */
  readonly spawnCell?: readonly [number, number];
  readonly map?: string;
  readonly reward?: number;
  readonly runLength?: number;
  readonly mvpTime?: number;
  readonly mobLevel?: number;
  /** 該關卡職業經驗完整成長上限（對應 bundle `pt[id].jobCap`，超過後職業經驗大幅遞減） */
  readonly jobCap?: number;
  readonly jobExp?: number;
  readonly charExp?: number;
  readonly gemExp?: number;
  readonly monsters: readonly string[];
  readonly minis: readonly StageBossSpawn[];
  readonly mvp: StageBossSpawn;
  readonly waves?: readonly StageWaveDefinition[];
}

/** 額外／特殊關卡執行設定（如 sunken_story, endless, mvp_arena） */
export interface SpecialStageDefinition {
  readonly id: string;
  readonly name: string;
  readonly map?: string;
  readonly runLength?: number;
  /** 該關卡職業經驗完整成長上限（對應 bundle `pt[id].jobCap`，超過後職業經驗大幅遞減） */
  readonly jobCap?: number;
  readonly charExp?: number;
  readonly gemExp?: number;
  readonly reward?: number;
  readonly storyOnly?: boolean;
  readonly season?: boolean;
  readonly monsters: readonly string[];
  readonly minis: readonly StageBossSpawn[];
  readonly mvp: StageBossSpawn | null;
  readonly waves: readonly StageWaveDefinition[];
}

/** 關卡解鎖條件評估所需之最小角色進度輸入（避免跨 entity 匯入 character） */
export interface StageUnlockProgressInput {
  readonly jobLevel: number;
  readonly gearScore: number;
  readonly forgeStageEligibility?: readonly string[];
  readonly mvpsDefeated?: readonly string[];
  readonly stagesCleared?: readonly string[];
  readonly promotion?: string | null;
}

/** 關卡解鎖判定結果（對應 bundle Ym） */
export interface StageUnlockStatus {
  readonly needMvpStage: StageDefinition | null;
  readonly mvpOk: boolean;
  readonly gsOk: boolean;
  readonly jobOk: boolean;
  readonly unlocked: boolean;
  readonly cleared: boolean;
  readonly storyOk: boolean;
  readonly closed: boolean;
}
