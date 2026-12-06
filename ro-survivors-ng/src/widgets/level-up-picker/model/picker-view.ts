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
  /** 稀有度（0 為普通）。 */
  readonly rarity?: number;
  readonly focused?: boolean;
}

/** 欄位圖示由戰鬥頁解析。普通攻擊獨立於技能欄位計數。 */
export interface PickerSkillSlotView {
  readonly id: string;
  readonly nameKey: string;
  readonly icon: string;
  readonly level: number;
  readonly isPassive?: boolean;
}

export interface PickerSkillSlotsView {
  readonly jobRank: 1 | 2;
  readonly basic?: PickerSkillSlotView;
  readonly learned: readonly PickerSkillSlotView[];
}

/** 三選一覆蓋層的顯示資料。 */
export interface PickerView {
  readonly choices: readonly PickerChoiceView[];
  readonly source?: 'level' | 'bank' | 'chest' | 'shrine' | 'deity';
  readonly level?: number;
  readonly chestCost?: number;
  /** 戰鬥頁提供本局欄位狀態。learned 為空陣列時顯示所有空格。 */
  readonly skillSlots?: PickerSkillSlotsView;
  /** 戰鬥控制器已接線時才允許啟用自動技能。 */
  readonly canAutoSelectSkills?: boolean;
  /** 本局的初始可用次數。用來區分未購買與次數用完。 */
  readonly perkLimits?: Readonly<Partial<Record<'reroll' | 'banish' | 'focus', number>>>;
  readonly rerollsLeft: number;
  readonly banishesLeft: number;
  readonly focusesLeft: number;
}
