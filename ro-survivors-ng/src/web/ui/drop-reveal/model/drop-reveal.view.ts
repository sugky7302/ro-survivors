import type { QualityTooltipContent } from '@web/ui/controls';
import type { TranslationArgs } from '@web/adapters/locale';

/** 掉落揭曉所需的名稱、圖示及裝備詳情。 */
export interface DropRevealItemView {
  /** 每次掉落使用不同的識別碼，即使是同一種物品。 */
  readonly id: string | number;
  readonly nameKey: string;
  /** 已依語系組好的顯示名稱（裝備後綴，對應原作 `to(id, vh(affixes))`）；存在時優先於 nameKey。 */
  readonly name?: string;
  readonly kind: 'gear' | 'card' | 'egg';
  readonly quality: number;
  readonly artUrl?: string;
  readonly iconUrl?: string;
  readonly gearTooltip?: QualityTooltipContent;
  readonly details?: readonly { readonly key: string; readonly args?: TranslationArgs }[];
}

/** 描述目前待展示的掉落物。 */
export interface DropRevealView {
  /** 依拾取順序排列。元件結束本次揭曉時會從隊首移除該筆。 */
  readonly queue?: readonly DropRevealItemView[];
}
