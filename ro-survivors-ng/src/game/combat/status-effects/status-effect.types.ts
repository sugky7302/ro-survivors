import type {
  ExpandedStatusId, StatusDirection, StatusImmunityReason, StatusRejectionReason,
  StatusTargetElement, StatusTargetRace, StatusTargetTier,
} from './status-effect.constants';

/**
 * 抗性計算權重：每一點素質對應的抗性分（滿 100 分即 100% 抗性）。
 * `mdefOrInt` 代表 RO 魔防抗性：有傳入 `mdef` 時採 `mdef`，未傳入時以 `int` 代理。
 */
export interface StatusStatWeights {
  readonly vit?: number;
  readonly int?: number;
  readonly agi?: number;
  readonly luk?: number;
  readonly mdefOrInt?: number;
}

/** 持續傷害（DoT）參數。 */
export interface StatusDotConfig {
  /** 每幾秒結算一次（預設對齊原作 0.5 s）。 */
  readonly intervalSec: number;
  /** 每次結算扣除之最大生命比例（例如 0.015 = 1.5% MaxHP）。 */
  readonly maxHpRatioPerTick: number;
  /** 每次結算的最低傷害（觸及保留下限時不適用）。 */
  readonly minDamage: number;
  /** 最低血量保留比例（例如中毒與石化為 0.25，不致死；出血為 0，可致死）。 */
  readonly minHpFloorRatio: number;
  /** 是否可使目標 HP 歸 0。 */
  readonly lethal: boolean;
}

/** 異常狀態啟動期間的能力與行為修正。 */
export interface StatusModifierConfig {
  /** 完全無法移動、普攻、施放技能與使用道具（暈眩、冰凍、石化、睡眠）。 */
  readonly incapacitated?: boolean;
  /** 禁止施放主動技能（沉默；仍可移動與基本攻擊）。 */
  readonly cannotCastSkills?: boolean;
  /** 受到直接傷害時立即解除（睡眠、冰凍、石化）。 */
  readonly wakeOnDamage?: boolean;
  /** 禁止自然生命回復（中毒、出血）。 */
  readonly blockNaturalRegen?: boolean;
  /** 迴避倍率（0 代表 FLEE 歸 0；0.75 代表 FLEE -25%）。 */
  readonly fleeMult?: number;
  /** 命中倍率（0.75 代表 HIT -25%，於本遊戲對應失誤率 25%）。 */
  readonly hitMult?: number;
  /** 物理攻擊倍率（0.75 代表 ATK -25%）。 */
  readonly atkMult?: number;
  /** 防禦倍率（0.5 代表 DEF -50%；0.75 代表 DEF -25%）。 */
  readonly defMult?: number;
  /** 移動速度倍率（0.6 代表移速 -40%）。 */
  readonly moveSpeedMult?: number;
  /** 強制覆寫 LUK（詛咒將 LUK 降為 0）。 */
  readonly lukOverride?: number;
  /** 受擊時額外被暴擊率（睡眠 +0.5，近似 RO 雙倍暴擊威脅）。 */
  readonly incomingCritBonus?: number;
  /** 畫面可視範圍縮放（黑暗 0.6）。 */
  readonly visionScale?: number;
  /** 防禦屬性強制覆寫（冰凍轉水 1、石化轉地 1）。 */
  readonly elementOverride?: 'water' | 'earth';
}

/** 單一擴充異常狀態的靜態定義。 */
export type { ExpandedStatusDefinition } from './expanded-statuses.schema';

/** 目標用於抗性計算的素質快照（與 `BattlePlayerStats` 相容）。 */
export interface StatusTargetStats {
  readonly vit?: number;
  readonly int?: number;
  readonly agi?: number;
  readonly luk?: number;
  /** 選用魔防欄位；本遊戲角色未提供時由 `int` 代理。 */
  readonly mdef?: number;
}

/** 目標用於免疫判斷的身分與抗性特徵。 */
export interface StatusImmunityProfile {
  readonly tier?: StatusTargetTier;
  readonly element?: StatusTargetElement;
  readonly race?: StatusTargetRace;
  /** 外部強制全異常免疫（例如特定頭目協議、卡片或無敵效果）。 */
  readonly statusImmune?: boolean;
  /** 額外免疫的特定狀態清單（例如防暈／防沉默卡片）。 */
  readonly immuneStatuses?: readonly ExpandedStatusId[];
}

/** 進行中的單一異常狀態實例（不可變資料，供純函式推進）。 */
export interface ActiveStatusInstance {
  readonly id: ExpandedStatusId;
  readonly remainingSec: number;
  readonly tickAccSec: number;
  readonly stacks: number;
}

/** 記錄目標是否免疫。只有免疫時才提供原因。 */
export interface StatusImmunityResult {
  readonly immune: boolean;
  readonly reason?: StatusImmunityReason;
}

/** 描述一次狀態施加所需的方向、機率、目標抗性與既有狀態。 */
export interface StatusApplicationParams {
  readonly statusId: ExpandedStatusId;
  readonly direction: StatusDirection;
  /** 擴充內容總開關；關閉時一律不套用任何擴充異常狀態。 */
  readonly expandedContent: boolean;
  /** 技能或攻擊的基礎觸發機率（0..1）。 */
  readonly baseChance: number;
  /** 選用覆寫基本持續秒數；省略時採用目錄的 `baseDurationSec`。 */
  readonly baseDurationSec?: number;
  readonly targetStats: StatusTargetStats;
  readonly targetProfile?: StatusImmunityProfile;
  readonly existing?: ActiveStatusInstance | null;
  /** 決定性亂數來源（回傳 [0, 1)）；預設使用 `Math.random`。 */
  readonly rng?: () => number;
}

/** 記錄施加判定與抗性。呼叫端可依拒絕原因區分免疫與機率判定失敗。 */
export interface StatusApplicationResult {
  readonly applied: boolean;
  readonly reason?: StatusRejectionReason;
  readonly immunityReason?: StatusImmunityReason;
  readonly chanceResistance: number;
  readonly durationResistance: number;
  readonly effectiveChance: number;
  readonly durationSec: number;
  readonly nextState: ActiveStatusInstance | null;
}

/** 回傳本次步進的持續傷害與剩餘生命。狀態結束時不再保留下一步狀態。 */
export interface StatusTickResult {
  readonly nextState: ActiveStatusInstance | null;
  readonly expired: boolean;
  readonly tickCount: number;
  readonly damage: number;
  readonly nextHp: number;
  readonly lethal: boolean;
}

/** 一般怪物攻擊附帶擴充異常狀態的靜態對應（每個怪物最多一種、頭目不列入）。 */
export type { MonsterStatusAttack } from './monster-status-attacks.schema';

/** 彙總多個啟動中異常狀態後的最終修正值。 */
export interface AggregatedStatusModifiers {
  readonly incapacitated: boolean;
  readonly cannotCastSkills: boolean;
  readonly wakeOnDamage: boolean;
  readonly blockNaturalRegen: boolean;
  readonly fleeMult: number;
  readonly hitMult: number;
  readonly atkMult: number;
  readonly defMult: number;
  readonly moveSpeedMult: number;
  readonly lukOverride: number | null;
  readonly incomingCritBonus: number;
  readonly visionScale: number;
  readonly elementOverride: 'water' | 'earth' | null;
}
