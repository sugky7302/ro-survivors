/** 三選一卡片的顯示資料。戰鬥頁的 BattlePickerState 在結構上符合此型別。 */
export interface PickerChoiceView {
  readonly id: string;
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

/** 三選一覆蓋層的顯示資料。 */
export interface PickerView {
  readonly choices: readonly PickerChoiceView[];
  readonly rerollsLeft: number;
  readonly banishesLeft: number;
  readonly focusesLeft: number;
}
