import type { BattleSkillModDelta } from '../characters/stats/stats.types';
import type { SkillArea } from './skill-host-values';
import type { SkillTooltipStat } from './skill-tooltip-stats';
import type { SkillLevelBreakdown, SkillUpgradeEntry } from './skill-upgrade-values';

/** 沿用戰場公開名稱，供戰況及快照讀取升級歷程。 */
export type BattleSkillUpgradeEntry = SkillUpgradeEntry;

/** 沿用戰場公開名稱，供戰況及提示讀取技能等級明細。 */
export type BattleSkillLevelBreakdown = SkillLevelBreakdown;

/** 原作 o4 讀取的目前戰鬥數值。 */
export interface BattleSkillTooltipStats {
  readonly gearLevel?: BattleSkillLevelBreakdown;
  readonly damagePerHit: number;
  readonly damageBonus: number;
  /** 二轉或進階技能的升級卡增傷。已併入每擊傷害與傷害加成。 */
  readonly upgradeDamage?: number;
  /** 此技能自己的局內升級卡加總，供卡片與技能說明顯示。 */
  readonly cardUpgrades?: BattleSkillModDelta;
  /** 此技能的傷害卡經遞減後貢獻的加成。 */
  readonly effectiveCardDamage?: number;
  readonly cooldownMs: number;
  readonly baseCooldownMs: number;
  /** 房間軌道加成前的固定動作與冷卻總長、詠唱秒數，供提示比較配置前後。 */
  readonly beforeTrack?: { readonly cooldownMs: number; readonly castSeconds: number };
  readonly castSeconds: number;
  readonly detail: readonly SkillTooltipStat[];
  readonly effects: readonly { key: string; value: number }[];
  /** 由戰鬥計算的實際機率與武器速度。 */
  readonly overflow?: {
    readonly critChance: number;
    readonly critMultiplier: number;
    readonly doubleChance?: number;
    readonly attack?: { readonly attacksPerSecond: number; readonly damageMultiplier: number };
  };
}

/** 詠唱的屬性光柱及落點提示，僅供場景呈現。 */
export interface BattleCastVisual {
  readonly element: string;
  /** 半徑涵蓋技能的全部地面判定區域，包括隨機散布或多格落點。 */
  readonly area?: SkillArea;
}

/** 玩家已習得主動／普攻技能執行狀態。 */
export interface BattleSkillSlotState {
  readonly gearLevel?: BattleSkillLevelBreakdown;
  readonly id: string;
  readonly isBasic: boolean;
  readonly level: number;
  readonly cooldownMs: number;
  readonly maxCooldownMs: number;
  /** 房間制主動槽的累計成功出手次數。包含命中觸發，不另計連發與回音。 */
  readonly casts?: number;
  /** 房間制單次施放的完整費用。普攻為零，回響與連發不重扣。 */
  readonly spCost?: number;
  /** 施放後須保留的共享 SP 百分比，按本技能所在軌道判定。 */
  readonly reservePercent?: number;
  readonly retrying?: boolean;
  /** 詠唱期間供畫面讀取的計時。 */
  readonly castingMs?: number;
  readonly castingTotalMs?: number;
  readonly castVisual?: BattleCastVisual;
  readonly mods: BattleSkillModDelta;
  readonly history: readonly BattleSkillUpgradeEntry[];
}

/** 單一技能傷害統計。 */
export interface BattleSkillDamageEntry {
  readonly skillId: string;
  readonly totalDamage: number;
  readonly hits: number;
  readonly kills: number;
  readonly maxHit: number;
  readonly sinceSec: number;
  readonly byPart: Readonly<Record<string, number>>;
}
