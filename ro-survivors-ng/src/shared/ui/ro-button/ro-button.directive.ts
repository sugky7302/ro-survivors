/**
 * RO 風格按鈕指令（套用於原生 button 與 a 元素，保留完整鍵盤與無障礙語意）。
 * 來源：ro-survivors-frontend-2026-12-02/build/main-hOcO6pzu.css（.ro-btn）。
 */
import { Directive, input } from '@angular/core';

export type RoButtonVariant = 'default' | 'primary' | 'danger';
export type RoButtonSize = 'normal' | 'small';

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
