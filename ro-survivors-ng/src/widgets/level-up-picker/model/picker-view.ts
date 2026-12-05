/** 三選一卡片的顯示資料。戰鬥頁的 BattlePickerState 在結構上符合此型別。 */
export interface PickerChoiceView {
  readonly id: string;
  readonly titleKey: string;
  readonly descriptionKey: string;
  readonly descriptionArgs?: Readonly<Record<string, string | number>>;
  readonly icon: string;
}

/** 三選一覆蓋層的顯示資料。 */
export interface PickerView {
  readonly choices: readonly PickerChoiceView[];
  readonly rerollsLeft: number;
  readonly banishesLeft: number;
  readonly focusesLeft: number;
}
