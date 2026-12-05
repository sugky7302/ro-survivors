import { ChangeDetectionStrategy, Component, EventEmitter, HostListener, Output, input } from '@angular/core';
import { TranslatePipe } from '@shared/lib/i18n';
import type { BattlePickerState } from '@pages/battle/model';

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
          <button type="button" class="pk-card" (click)="choose.emit(i)">
            @if (choice.icon) {
              <img [src]="icon(choice.icon)" alt="" />
            }
            <b>{{ choice.titleKey | translate }}</b>
            <small>{{ choice.descriptionKey | translate: choice.descriptionArgs }}</small>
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
      .pk-card { flex: 1; display: flex; flex-direction: column; gap: 4px; align-items: center; padding: 8px; }
      .pk-card img { width: 48px; height: 48px; image-rendering: pixelated; }
      .pk-actions { display: flex; gap: 8px; }
    `,
  ],
})
export class LevelUpPickerComponent {
  readonly picker = input.required<BattlePickerState>();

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
    return icon.startsWith('/') ? icon : `assets/icons/${icon}.png`;
  }
}
