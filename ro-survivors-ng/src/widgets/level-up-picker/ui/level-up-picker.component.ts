import { ChangeDetectionStrategy, Component, EventEmitter, HostListener, Output, input } from '@angular/core';

import { TranslatePipe } from '@shared/lib/i18n';
import type { PickerView } from '../model/picker-view';

/** 升級／寶箱三選一覆蓋層。只呈現模擬器給的選項，不改變模擬狀態。 */
@Component({
  selector: 'level-up-picker',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="picker">
      <h2>{{ 'Elige una habilidad' | translate }}</h2>
      <div class="pk-cards">
        @for (choice of picker().choices; track choice.id; let i = $index) {
          <button
            type="button"
            class="pk-card"
            [class.focused]="choice.focused"
            [style.borderColor]="rarityColor(choice.rarity ?? 0)"
            (click)="choose.emit(i)"
          >
            @if (choice.icon) {
              <img [src]="icon(choice.icon)" alt="" />
            }
            @if (choice.badgeKey) {
              <span class="pk-badge">{{ choice.badgeKey | translate }}</span>
            }
            @if (choice.freshKey) {
              <span class="pk-fresh">{{ choice.freshKey | translate }}</span>
            }
            <b class="pk-name">{{ choice.titleKey | translate }}</b>
            @if (choice.subKey) {
              <small class="pk-sub">{{ choice.subKey | translate: choice.descriptionArgs }}</small>
            }
            @for (line of choice.lines ?? []; track line) {
              <small class="pk-line">{{ line }}</small>
            }
            <kbd>{{ i + 1 }}</kbd>
          </button>
        }
      </div>
      <div class="pk-actions">
        <button type="button" (click)="reroll.emit()" [disabled]="picker().rerollsLeft <= 0">{{ 'Reroll deck' | translate }} ({{ picker().rerollsLeft }})</button>
        <button type="button" (click)="banish.emit(0)" [disabled]="picker().banishesLeft <= 0">{{ 'Banish' | translate }} ({{ picker().banishesLeft }})</button>
        <button type="button" (click)="focus.emit(0)" [disabled]="picker().focusesLeft <= 0">{{ 'Focus' | translate }} ({{ picker().focusesLeft }})</button>
      </div>
    </div>
  `,
  styles: [
    `
      .picker { display: flex; flex-direction: column; gap: 12px; }
      .pk-cards { display: flex; gap: 12px; }
      .pk-card { flex: 1; display: flex; flex-direction: column; gap: 4px; align-items: center; padding: 8px; border: 2px solid #9aa6c4; background: #fff; border-radius: 8px; }
      .pk-card.focused { box-shadow: 0 0 0 3px rgba(92, 179, 255, .5); }
      .pk-card img { width: 48px; height: 48px; image-rendering: pixelated; }
      .pk-name { font-size: 15px; line-height: 1.2; text-align: center; }
      .pk-badge { font-size: 11px; padding: 1px 8px; border-radius: 999px; background: #eaeff9; }
      .pk-fresh { font-size: 11px; color: #c79a3a; font-weight: 900; }
      .pk-sub, .pk-line { font-size: 12px; color: #6c7896; text-align: center; }
      .pk-actions { display: flex; gap: 8px; }
    `,
  ],
})
export class LevelUpPickerComponent {
  /** 原作 uf(rarity)：稀有度 → 顏色。rarity<=0 為灰。 */
  protected rarityColor(rarity: number): string {
    if (rarity <= 0) return '#9aa6c4';
    // 原作 `uf=a=>a<=0?"#9aa6c4":ia(a)`，`ia` 讀取 soul_linker 的稀有度表 `cm[a].color`。
    const colors = ['#f2f2f2', '#3ddc5a', '#2f7bff', '#a040ff', '#ff9a2e', '#e0394f'];
    return colors[Math.min(rarity, colors.length - 1)] ?? '#9aa6c4';
  }

  readonly picker = input.required<PickerView>();

  @Output() choose = new EventEmitter<number>();
  @Output() reroll = new EventEmitter<void>();
  @Output() banish = new EventEmitter<number>();
  @Output() focus = new EventEmitter<number>();

  @HostListener('window:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    const index = ['1', '2', '3'].indexOf(event.key);
    if (index >= 0) this.choose.emit(index);
  }

  protected icon(icon: string): string {
    if (!icon) return '';
    if (icon.startsWith('/') || icon.startsWith('assets/') || icon.startsWith('icons/') || icon.startsWith('items/')) return icon;
    return `assets/icons/${icon}.png`;
  }
}
