import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  output,
  viewChild,
} from '@angular/core';
import { SettingsComponent } from '@features/settings';
import { TranslatePipe } from '@shared/lib/i18n';
import { RoButtonDirective, RoWindowComponent } from '@shared/ui';

@Component({
  selector: 'app-options',
  imports: [SettingsComponent, RoWindowComponent, RoButtonDirective, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #options [attr.aria-label]="'Opciones' | translate" (cancel)="close($event)">
      <ro-window [windowTitle]="'Opciones' | translate">
        <app-settings />
        <div roWindowFooter class="btn-row pad">
          <span class="spacer"></span>
          <button roButton variant="primary" type="button" (click)="close()">
            {{ 'Cerrar' | translate }}
          </button>
        </div>
      </ro-window>
    </dialog>
  `,
  styles: `
    dialog {
      zoom: var(--ui);
      border: 0;
      padding: 0;
      color: var(--ro-text);
      background: transparent;
      width: min(520px, calc((100vw - 24px) / var(--ui)));
    }
    dialog::backdrop {
      background: rgb(15 20 40 / 0.56);
    }
    ro-window {
      max-height: min(685px, calc(90dvh / var(--ui)));
    }
  `,
})
export class OptionsComponent {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('options');
  readonly closed = output<void>();

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    this.dialog().nativeElement.close();
    this.closed.emit();
  }
}
