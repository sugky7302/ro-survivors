import type { QualityTooltipContent, StatDeltaRow } from '@web/ui/controls';
import type { SkillTooltipData } from '@web/ui/skill';

/** 三選一卡片的顯示資料。戰鬥頁的 BattlePickerState 在結構上符合此型別。 */
export interface PickerChoiceView {
  readonly id: string;
  readonly targetId?: string;
  readonly titleKey: string;
  readonly descriptionKey: string;
  readonly descriptionArgs?: Readonly<Record<string, string | number>>;
  readonly icon: string;
  /** 徽章（如「Habilidad」）。 */
  readonly badgeKey?: string;
  /** 新鮮標記（如「¡NUEVA!」）。 */
  readonly freshKey?: string;
  /** 副標（型別 · 稀有度 · 等級）。 */
  readonly subKey?: string;
  /** 說明行。 */
  readonly lines?: readonly string[];
  /** 由戰鬥頁提供的技能強化效果。 */
  readonly effectRows?: readonly StatDeltaRow[];
  /** 升級前的技能等級與模擬結果，獨立於詞綴面額。 */
  readonly fromLevel?: number;
  readonly actualValues?: readonly string[];
  /** 稀有度（0 為普通）。 */
  readonly rarity?: number;
  readonly focused?: boolean;
  /** 天賦卡可使用的技能名稱 key，卡片底下以標籤顯示。 */
  readonly appliesToKeys?: readonly string[];
  /** 戰鬥頁提供單卡重抽的資格。 */
  readonly canReroll?: boolean;
  /** 戰鬥頁提供單項強化放逐的資格。 */
  readonly canBanishUpgrade?: boolean;
  /** 原作 noBanUp。只剩一項可用強化時，保留按鈕並停用。 */
  readonly noBanUp?: boolean;
}

/** 欄位圖示由戰鬥頁解析。普通攻擊獨立於技能欄位計數。 */
export interface PickerSkillSlotView extends Pick<SkillTooltipData, 'rows' | 'upgrades'> {
  readonly id: string;
  readonly nameKey: string;
  readonly icon: string;
  readonly level: number;
  readonly isPassive?: boolean;
}

/** 描述選卡時已用的技能格及容量。 */
export interface PickerSkillSlotsView {
  readonly jobRank: 1 | 2 | 3;
  readonly basic?: PickerSkillSlotView;
  readonly learned: readonly PickerSkillSlotView[];
}

/** 可直接使用戰鬥 HUD 解析的欄位狀態與素材。 */
export interface PickerRunItemSlotView {
  readonly slot: string;
  readonly state: 'filled' | 'empty' | 'locked' | 'hidden';
  readonly nameKey: string;
  readonly nameArgs?: Readonly<Record<string, string | number>>;
  readonly itemId?: string | null;
  readonly icon?: string;
  readonly quality?: number | null;
  readonly level?: number;
  /** 已持有道具的各次抽選值，供精煉卡呈現前後效果。 */
  readonly values?: readonly number[];
  readonly tooltip?: QualityTooltipContent;
}

/** 描述選寶箱時的道具格及可用容量。 */
export interface PickerChestSlotsView {
  readonly entries: readonly PickerRunItemSlotView[];
  /** 原作在一般關卡顯示 6，無盡之塔顯示 5。 */
  readonly capacity: number;
}

/** 三選一覆蓋層的顯示資料。 */
export interface PickerView {
  readonly isTower?: boolean;
  readonly choices: readonly PickerChoiceView[];
  readonly source?: 'level' | 'bank' | 'chest' | 'shrine' | 'altar' | 'room';
  /** 房間選卡共用升級卡面，標題由目前開啟的獎勵類型決定。 */
  readonly roomTitleKey?: string;
  readonly level?: number;
  readonly chestCost?: number;
  /** 戰鬥頁提供本局欄位狀態。learned 為空陣列時顯示所有空格。 */
  readonly skillSlots?: PickerSkillSlotsView;
  readonly chestSlots?: PickerChestSlotsView;
  /** 戰鬥控制器已接線時才允許啟用自動技能。 */
  readonly canAutoSelectSkills?: boolean;
  /** 戰鬥控制器提供自動寶箱操作時才顯示按鈕。 */
  readonly canAutoSelectChests?: boolean;
  /** 本局的初始可用次數。用來區分未購買與次數用完。 */
  readonly perkLimits?: Readonly<Partial<Record<'reroll' | 'reroll_card' | 'banish' | 'banish_up' | 'focus', number>>>;
  readonly rerollsLeft: number;
  readonly rerollCardsLeft?: number;
  readonly banishesLeft: number;
  readonly banishUpsLeft?: number;
  readonly focusesLeft: number;
}
