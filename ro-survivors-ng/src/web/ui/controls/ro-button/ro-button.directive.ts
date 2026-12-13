/**
 * RO 風格按鈕指令（套用於原生 button 與 a 元素，保留完整鍵盤與無障礙語意）。
 * 來源：ro-survivors-frontend-2026-12-02/build/main-hOcO6pzu.css（.ro-btn）。
 */
import { Directive, input } from '@angular/core';

export const RoButtonVariant = {
  Default: 'default',
  Primary: 'primary',
  Danger: 'danger',
} as const;

/** 依操作的重要性與風險選取按鈕外觀。 */
export type RoButtonVariant = (typeof RoButtonVariant)[keyof typeof RoButtonVariant];
export const RoButtonSize = {
  Normal: 'normal',
  Small: 'small',
} as const;

/** 依可用空間選取按鈕尺寸。 */
export type RoButtonSize = (typeof RoButtonSize)[keyof typeof RoButtonSize];

/** 統一套用按鈕外觀與操作狀態。 */
@Directive({
  selector: 'button[roButton], a[roButton]',
  host: {
    class: 'ro-btn',
    '[class.primary]': 'variant() === "primary"',
    '[class.danger]': 'variant() === "danger"',
    '[class.small]': 'size() === "small"',
    '[class.active]': 'active()',
  },
})
export class RoButtonDirective {
  readonly variant = input<RoButtonVariant>('default');
  readonly size = input<RoButtonSize>('normal');
  readonly active = input<boolean>(false);
}
