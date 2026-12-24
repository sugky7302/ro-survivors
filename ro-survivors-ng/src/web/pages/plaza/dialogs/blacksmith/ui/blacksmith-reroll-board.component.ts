import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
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
  /** 重擲消耗的礦石名稱與持有數。每次固定消耗一個。 */
  readonly ore: { readonly name: string; readonly owned: number };
  readonly canReroll: boolean;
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

  private readonly i18n = inject(TranslateService);

  /** 只有已鎖定的詞綴標示鎖定，其餘明確標示未鎖定。有階級時在範圍前列出階級。 */
  protected readonly view = computed(() => this.model().slots.map((slot): StageSlot => ({
    ...slot,
    range: slot.range && slot.tier
      ? this.i18n.t('npc.fp.board.range', { tier: slot.tier, range: slot.range }) : slot.range,
    badge: this.isLocked(slot.index)
      ? { tone: 'lock', text: this.i18n.t('npc.blacksmith.rerollBoard.locked') }
      : { tone: 'open', text: this.i18n.t('npc.blacksmith.rerollBoard.unlocked') },
  })));
  protected readonly selected = computed(() => this.model().slots.find(s => s.index === this.target()));

  /** 判斷詞綴是否已付費鎖定。 */
  protected isLocked(index: number): boolean {
    return this.model().locks.includes(index);
  }
}
