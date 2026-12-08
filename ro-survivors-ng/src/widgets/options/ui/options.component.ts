import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  output,
  viewChild,
} from '@angular/core';
import { AutoBackupSettingsComponent } from '@features/auto-backup';
import { SettingsComponent } from '@features/settings';
import { TranslatePipe } from '@shared/lib/i18n';
import { RoButtonDirective, RoWindowComponent } from '@shared/ui';

@Component({
  selector: 'app-options',
  imports: [SettingsComponent, AutoBackupSettingsComponent, RoWindowComponent, RoButtonDirective, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #options id="options" [attr.aria-label]="'global.options' | translate" (cancel)="close($event)">
      <ro-window class="options-window" [windowTitle]="'global.options' | translate">
        <app-settings #settings>
          <ro-auto-backup-settings settingsAutoBackup />
        </app-settings>
        <div roWindowFooter class="btn-row pad opt-footer">
          @if (settings.canReset()) {
            <button roButton type="button" id="opt-defaults" (click)="settings.reset()">
              {{ 'settings.restoreDefaults' | translate }}
            </button>
          }
          @if (settings.canInstall()) {
            <button roButton type="button" id="opt-install" (click)="settings.install()">
              {{ 'global.install' | translate }}
            </button>
          }
          <span class="spacer"></span>
          <button roButton variant="primary" type="button" id="opt-close" (click)="close()">
            {{ 'global.close' | translate }}
          </button>
          <small class="opt-version" id="opt-version">
            {{ 'global.version' | translate: { v: settings.versionLabel() } }}
          </small>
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
      width: min(520px, calc((100vw - 32px) / var(--ui)));
    }
    dialog::backdrop {
      background: rgb(15 20 40 / 0.56);
    }
    .options-window {
      width: 100%;
      max-height: min(685px, calc(90dvh / var(--ui)));
    }
    .opt-footer {
      flex-wrap: wrap;
    }
    .opt-version {
      flex-basis: 100%;
      text-align: center;
      font-size: var(--fs-sm);
      color: var(--ro-muted);
    }
  `,
})
/** 呈現可重用的設定視窗及頁尾操作。 */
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
