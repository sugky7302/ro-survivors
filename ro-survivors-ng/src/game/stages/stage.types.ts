import type { StageDefinition } from './stages.schema';

/** 關卡解鎖條件評估所需之最小角色進度輸入（避免跨 entity 匯入 character） */
export interface StageUnlockProgressInput {
  readonly jobLevel: number;
  readonly gearScore: number;
  readonly forgeStageEligibility?: readonly string[];
  readonly legacyStageGearAccess?: readonly string[];
  readonly mvpsDefeated?: readonly string[];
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
  readonly unlocked: boolean;
  readonly cleared: boolean;
  readonly storyOk: boolean;
  readonly closed: boolean;
}
