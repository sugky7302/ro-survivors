import type { AdvancedProfile } from '../characters/advancement';
import type { EntryLock } from './world-map.constants';
import type { StageDefinition } from './stages.schema';

/** 關卡解鎖條件評估所需之最小角色進度輸入（避免跨 entity 匯入 character） */
export interface StageUnlockProgressInput extends AdvancedProfile {
  readonly level?: number;
  readonly jobLevel: number;
  readonly gearScore: number;
  readonly forgeStageEligibility?: readonly string[];
  readonly legacyStageGearAccess?: readonly string[];
  readonly mvpsDefeated?: readonly string[];
  readonly glastRescued?: boolean;
  readonly stagesCleared?: readonly string[];
  readonly job?: string;
  readonly promotion?: string | null;
}

/** 關卡解鎖判定結果（對應 bundle Ym） */
export interface StageUnlockStatus {
  readonly needMvpStage: StageDefinition | null;
  readonly mvpOk: boolean;
  readonly gsOk: boolean;
  readonly jobOk: boolean;
  readonly promotionOk?: boolean;
  /** 自由選關入口的最低角色等級與是否達標，供條件列顯示真正擋住入場的原因。 */
  readonly levelMin?: number;
  readonly levelOk?: boolean;
  /** 地點達標後仍可能需要先進行劇情。 */
  readonly unlocked: boolean;
  /** 目前入口可以直接開新局，尚須由宿主檢查未結算的單局與鍛造。 */
  readonly canEnter: boolean;
  readonly missing: readonly EntryLock[];
  readonly cleared: boolean;
  readonly storyOk: boolean;
  readonly closed: boolean;
}
