import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { getRarityByIndex } from '@entities/item';
import { TranslatePipe } from '@shared/lib/i18n';
import { RoGearIconComponent, RoButtonDirective, RoTooltipContentComponent } from '@shared/ui';
import type { DropRevealItemView, DropRevealView } from '../model/drop-reveal.view';

const DISMISS_DELAY_MS = 600;
const AUTO_DISMISS_MS = 4200;

// 原作 nextReveal() 以 28 枚粒子環繞立繪或圖示。
const BURST_PARTICLES = Array.from({ length: 28 }, (_, index) => {
  const angle = index / 28 * Math.PI * 2;
  const distance = 140 + index * 83 % 160;
  return {
    x: Math.round(Math.cos(angle) * distance),
    y: Math.round(Math.sin(angle) * distance),
    delay: 350 + index * 59 % 350,
  };
});

/** 原作 reveal() 和 nextReveal() 的單機掉落揭曉。 */
@Component({
  selector: 'app-drop-reveal',
  imports: [RoGearIconComponent, TranslatePipe, RoButtonDirective, RoTooltipContentComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './drop-reveal.component.html',
  styleUrl: './drop-reveal.component.css',
})
export class DropRevealComponent {
  readonly view = model<DropRevealView>({});
  /** 本筆已確認或時間到。此時 view 已移除該筆。 */
  readonly dismissed = output<DropRevealItemView['id']>();

  protected readonly activeItems = computed(() => (this.view().queue ?? []).slice(0, 1));
  protected readonly readyId = signal<DropRevealItemView['id'] | undefined>(undefined);
  protected readonly particles = BURST_PARTICLES;
  protected readonly rarity = getRarityByIndex;

  private readonly activeId = computed(() => this.activeItems()[0]?.id);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');
  private readonly confirm = viewChild<ElementRef<HTMLButtonElement>>('confirm');

  constructor() {
    effect((onCleanup) => {
      const id = this.activeId();
      this.readyId.set(undefined);
      if (id === undefined) return;

      const unlock = setTimeout(() => this.readyId.set(id), DISMISS_DELAY_MS);
      const timeout = setTimeout(() => this.nextReveal(id), AUTO_DISMISS_MS);
      onCleanup(() => {
        clearTimeout(unlock);
        clearTimeout(timeout);
      });
    });

    afterRenderEffect({
      write: (onCleanup) => {
        const dialog = this.dialog()?.nativeElement;
        if (!dialog) return;
        dialog.showModal();
        onCleanup(() => {
          if (dialog.open) dialog.close();
        });
      },
    });

    afterRenderEffect({
      write: () => this.confirm()?.nativeElement.focus({ preventScroll: true }),
    });
  }

  protected dismiss(event?: Event): void {
    event?.preventDefault();
    const id = this.activeId();
    if (id !== undefined && this.readyId() === id) this.nextReveal(id);
  }

  private nextReveal(id: DropRevealItemView['id']): void {
    if (this.activeId() !== id) return;
    this.view.update(({ queue = [] }) => ({ queue: queue.slice(1) }));
    this.dismissed.emit(id);
  }
}
