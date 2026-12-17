import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TranslatePipe } from '@web/adapters/locale';
import { RoButtonDirective } from '@web/ui/controls';
import { BlacksmithForgeStageComponent, type StageSlot } from './blacksmith-forge-stage.component';

/** 鎖定與重擲版面所需的資料。規則與費用由對話框計算。 */
export interface RerollModel {
  readonly itemId: number;
  readonly quality: number;
  readonly name: string;
  readonly meta: string;
  readonly quota: string;
  readonly slots: readonly (StageSlot & { readonly text: string })[];
  readonly locks: readonly number[];
  readonly lockCost: number;
  readonly rerollCost: number;
  readonly kafra: number;
  readonly canReroll: boolean;
  readonly lockedText: string;
  readonly qualityName: string;
  readonly primaryLabel: string;
  readonly primaryDisabled: boolean;
  readonly primaryAttr: 'data-pay-reroll' | 'data-confirm-reroll' | 'data-forge-confirm';
  readonly shortage?: string;
  readonly choice?: {
    readonly legend: string;
    readonly hint: string;
    readonly options: readonly { readonly id: number; readonly text: string }[];
  };
}

/** 傳說與升階裝備的鑄造版面：舞台選詞綴，右側鎖定或選為重擲目標，結果二選一。 */
@Component({
  selector: 'ro-blacksmith-reroll-board',
  imports: [TranslatePipe, RoButtonDirective, BlacksmithForgeStageComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './blacksmith-reroll-board.component.html',
  styleUrl: './blacksmith-forge-board.component.css',
})
export class BlacksmithRerollBoardComponent {
  readonly model = input.required<RerollModel>();
  readonly target = input<number | null>(null);
  readonly choice = input<number | null>(null);
  readonly saving = input(false);
  readonly toggleLock = output<number>();
  readonly setTarget = output<number>();
  readonly setChoice = output<number>();
  readonly primary = output<void>();
  readonly message = input('');

  protected readonly view = computed(() => this.model().slots.map((slot): StageSlot => ({
    ...slot,
    locked: this.model().locks.includes(slot.index),
    badge: this.model().locks.includes(slot.index) ? { tone: 'lock', text: this.model().lockedText } : slot.badge,
  })));
  protected readonly selected = computed(() => this.model().slots.find(s => s.index === this.target()));

  protected isLocked(index: number): boolean {
    return this.model().locks.includes(index);
  }
}
