/** 一個卡片孔或鑲嵌孔。只有已知效果的已鑲嵌孔提供右側加成文字。 */
export interface DetailIconRow {
  readonly label: string;
  readonly icon?: string | null;
  readonly shape: 'card' | 'gem';
  readonly filled: boolean;
  readonly quality?: number;
  readonly bonus?: string;
}

/** 詳情底部的圖示列與標籤。沒有列時只顯示標籤。 */
export interface DetailFooter {
  readonly rows: readonly DetailIconRow[];
  readonly badge?: string;
}
