import { signal } from '@angular/core';
import type { DropRevealItemView, DropRevealView } from '@web/ui/drop-reveal';

/** 管理單局待確認的掉落展示。輸入與結算時機由頁面控制。 */
export class DropRevealQueue {
  private readonly state = signal<DropRevealView>({});
  readonly view = this.state.asReadonly();

  /** 選卡優先。隱藏展示時保留佇列，避免遮住選項或在背景自動確認。 */
  visible(picking: boolean): DropRevealView {
    return picking ? {} : this.state();
  }

  /** 尚有展示時需延後結算。 */
  active(): boolean {
    return (this.state().queue?.length ?? 0) > 0;
  }

  /** 按事件順序加入同一影格的掉落，僅由空轉為非空時要求暫停輸入。 */
  enqueue(items: readonly DropRevealItemView[]): boolean {
    if (!items.length) return false;
    const first = !this.active();
    this.state.update(({ queue = [] }) => ({ queue: [...queue, ...items] }));
    return first;
  }

  /** 只移除已確認的掉落，保留其他展示的順序。 */
  dismiss(id: DropRevealItemView['id']): void {
    this.state.update(({ queue = [] }) => ({ queue: queue.filter(item => item.id !== id) }));
  }

  /** 離開本局時清除尚未確認的展示。 */
  clear(): void {
    this.state.set({});
  }
}
