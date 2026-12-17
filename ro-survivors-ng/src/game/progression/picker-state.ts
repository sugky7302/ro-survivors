import type { BattlePlayerStats, BattleSkillModDelta } from '../characters/stats/stats.types';
import type { BattleSkillTooltipStats } from '../skills/skill-state';

/** 同一次選卡計算所需的角色屬性與擴充效果。 */
export interface PickerPlayerValues {
  readonly stats: BattlePlayerStats;
  readonly derived: { readonly ext: Readonly<Record<string, number>> };
}

/** 比較選卡前與套用該卡後的實際戰鬥數值。 */
export interface PickerEffectPreview {
  /** 僅在本張卡跨過已投資的無盡連攜門檻時提供。 */
  readonly chainChance?: number;
  readonly skill?: { readonly before?: BattleSkillTooltipStats; readonly after: BattleSkillTooltipStats };
  readonly player?: {
    readonly before: PickerPlayerValues;
    readonly after: PickerPlayerValues;
    /** 被動卡與非神器寶箱卡在遞減前的屬性加總。 */
    readonly runCardsBefore?: Readonly<Record<string, number>>;
  };
}

/** 升級／寶箱／祭壇三選一選項種類。 */
export const BattlePickerChoiceKind = {
  NewSkill: 'new_skill',
  UpgradeSkill: 'upgrade_skill',
  Talent: 'talent',
  Passive: 'passive',
  RunItem: 'run_item',
  Heal: 'heal',
  Zeny: 'zeny',
} as const;
/** 由 BattlePickerChoiceKind 常數取得可用值。 */
export type BattlePickerChoiceKind = (typeof BattlePickerChoiceKind)[keyof typeof BattlePickerChoiceKind];

/** 升級說明行的結構資料（由頁面層以目前語系翻譯後交給 widget）。 */
export interface BattlePickerUpgradeLine {
  readonly part: {
    readonly aspect: string;
    readonly amount: number;
    readonly parts?: readonly BattlePickerUpgradeLine['part'][];
    readonly text?: string;
    readonly textArgs?: Readonly<Record<string, string | number>>;
  };
  readonly current: number;
  readonly base: number;
}

/** 單一升級選項。 */
export interface BattlePickerChoice {
  readonly id: string;
  readonly kind: BattlePickerChoiceKind;
  readonly targetId: string;
  readonly rarity: number;
  readonly freeSlot?: true;
  readonly extraTargets?: number;
  readonly extraCd?: number;
  readonly levels?: number;
  readonly titleKey: string;
  readonly descriptionKey: string;
  readonly descriptionArgs?: Readonly<Record<string, string | number>>;
  readonly icon: string;
  readonly aspect?: keyof BattleSkillModDelta;
  readonly amount?: number;
  readonly effect?: string;
  readonly effectArgs?: Readonly<Record<string, string | number>>;
  /** 這張被動卡已擲出的各項屬性加成。 */
  readonly passiveBonuses?: Readonly<Record<string, number>>;
  readonly focused?: boolean;
  /** 天賦卡：目前可使用此天賦的已學技能名稱 key，卡片底下以標籤顯示。 */
  readonly appliesToKeys?: readonly string[];
  /** 徽章 key（原作卡片欄位 `badge`，如「Habilidad」或稀有度名）。 */
  readonly badgeKey?: string;
  /** 新鮮標記 key（原作卡片欄位 `fresh`，如「¡NUEVA!」）。 */
  readonly freshKey?: string;
  /** 副標（原作卡片欄位 `sub`）。 */
  readonly subKey?: string;
  /** 說明行結構（原作卡片欄位 `lines`；頁面層以目前語系翻譯）。 */
  readonly lines?: readonly BattlePickerUpgradeLine[];
  /** 原作 canRerollCard：此卡可單卡重抽。 */
  readonly canReroll?: boolean;
  /** 原作 canBanishUpgrade：此卡可單項強化放逐。 */
  readonly canBanishUpgrade?: boolean;
}

/** 待玩家抉擇的選卡狀態。 */
export interface BattlePickerState {
  readonly source: 'level' | 'chest' | 'shrine' | 'bank' | 'altar';
  readonly level?: number;
  readonly chestCost?: number;
  readonly choices: readonly BattlePickerChoice[];
  readonly rerollsLeft: number;
  readonly rerollCardsLeft: number;
  readonly banishesLeft: number;
  readonly banishUpsLeft: number;
  readonly focusesLeft: number;
  readonly focusedIds: readonly string[];
  readonly banishedIds: readonly string[];
}
