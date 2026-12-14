import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output } from '@angular/core';
import { TranslatePipe } from '@web/adapters/locale';

/** 查詢條件變動時回第一頁。僅筆數變動時留在原頁，末頁消失時退至可用末頁。 */
export function itemPages(size: number, count: () => number, scope: () => string) {
  const pages = computed(() => Math.max(1, Math.ceil(count() / size)));
  const index = linkedSignal({
    source: () => ({ key: scope(), pages: pages() }),
    computation: (current, previous?: { source: { key: string; pages: number }; value: number }) =>
      previous && previous.source.key === current.key ? Math.min(previous.value, current.pages - 1) : 0,
  });
  const offset = computed(() => index() * size);
  return { index, pages, offset, size };
}

/** 背包與換裝清單共用的分頁控制。畫面頁碼從一開始，輸出索引從零開始。 */
@Component({
  selector: 'ro-item-pages',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (count() > 1) {
      <div class="item-pages">
        <button type="button" data-prev [disabled]="index() === 0" (click)="pageChange.emit(index() - 1)"
          [attr.aria-label]="'character.inventory.browse.previous' | translate">‹</button>
        <select #page [attr.aria-label]="'character.inventory.browse.page' | translate"
          (change)="pageChange.emit(page.selectedIndex)">
          @for (n of options(); track n) {
            <option [selected]="index() === n">{{ n + 1 }} / {{ count() }}</option>
          }
        </select>
        <button type="button" data-next [disabled]="index() + 1 >= count()" (click)="pageChange.emit(index() + 1)"
          [attr.aria-label]="'character.inventory.browse.next' | translate">›</button>
      </div>
    }
  `,
  styles: `
    .item-pages { display: flex; align-items: center; justify-content: center; gap: 6px; }
    button, select {
      background: var(--ro-panel); color: var(--ro-text); border: 1px solid var(--ro-line);
      border-radius: 8px; min-height: 28px; padding: 2px 9px; font: inherit; cursor: pointer;
    }
    button { font-weight: 800; font-size: var(--fs-md); min-width: 30px; }
    button:disabled { opacity: .45; cursor: default; }
  `,
})
export class ItemPagesComponent {
  readonly count = input.required<number>();
  readonly index = input.required<number>();
  readonly pageChange = output<number>();
  readonly options = computed(() => Array.from({ length: this.count() }, (_, i) => i));
}
