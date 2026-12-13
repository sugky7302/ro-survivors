import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';
import { TranslatePipe } from '@web/adapters/locale';

/** 顯示戰鬥中的一段對話。父頁面負責換句，並在段落結束時移除元件。 */
@Component({
  selector: 'battle-story-dialogue',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './story-dialogue.component.html',
  styleUrl: './story-dialogue.component.css',
})
export class StoryDialogueComponent {
  readonly line = input.required<readonly [speaker: string, text: string]>();
  readonly advance = output<void>();
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  /** 在整段對話期間限制焦點，避免換句時重新開啟視窗。 */
  constructor() {
    afterRenderEffect({
      write: (onCleanup) => {
        const dialog = this.dialog().nativeElement;
        dialog.showModal();
        onCleanup(() => dialog.close());
      },
    });
  }
}
