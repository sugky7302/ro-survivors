/**
 * 設定畫面的「自動備份」區塊（原作沒有的新功能）。
 * 顯示目前狀態、選擇資料夾、重新啟用與停用；不支援 File System Access API 時說明改用匯出存檔。
 */
import { AutoBackupStatus } from '../model/backup.types';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { TranslatePipe } from '@shared/lib/i18n';
import { RoButtonDirective } from '@shared/ui';
import { AutoBackupService } from '../model/auto-backup.service';

@Component({
  selector: 'ro-auto-backup-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, TranslatePipe, RoButtonDirective],
  template: `
    <section class="ab-block">
      <header>
        <b>{{ 'settings.backup.title' | translate }}</b>
        <small>{{ 'settings.backup.hint' | translate }}</small>
      </header>

      @if (!backup.supported()) {
        <p class="ab-note">{{ unsupportedMessage() ?? ('settings.backup.unsupported' | translate) }}</p>
      } @else {
        <p class="ab-status" [attr.data-status]="state().status">{{ statusKey() | translate }}</p>
        @if (state().folderName; as folder) {
          <p class="ab-meta">
            {{ 'settings.backup.folder' | translate: { name: folder } }}
            @if (state().lastBackupAt; as at) {
              <span> · {{ 'settings.backup.lastCopy' | translate: { time: (at | date: 'short') ?? '' } }}</span>
            }
          </p>
        }

        <div class="ab-actions">
          <button roButton type="button" data-testid="auto-backup-choose" (click)="backup.chooseFolder()">
            {{ (state().folderName ? 'settings.backup.changeFolder' : 'settings.backup.chooseFolder') | translate }}
          </button>
          @if (backup.needsPermission()) {
            <button
              roButton
              type="button"
              variant="primary"
              data-testid="auto-backup-reauthorize"
              (click)="backup.reauthorize()"
            >
              {{ 'global.backup.reauthorize' | translate }}
            </button>
          }
          @if (state().folderName) {
            <button roButton type="button" data-testid="auto-backup-disable" (click)="backup.disable()">
              {{ 'settings.backup.disable' | translate }}
            </button>
          }
        </div>

        <p class="ab-note">
          {{ 'settings.backup.importHint' | translate }}
        </p>
      }
    </section>
  `,
  styles: `
    .ab-block {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-top: 10px;
      padding: 10px 12px;
      border: 1px solid var(--ro-line);
      border-radius: 12px;
      background: var(--ro-panel-2);
    }
    .ab-block header { display: flex; flex-direction: column; }
    .ab-block header b { color: var(--ro-blue-3); font-size: var(--fs-md); }
    .ab-block header small, .ab-note { color: var(--ro-muted); font-size: var(--fs-xs); }
    .ab-status { margin: 0; font-weight: 800; font-size: var(--fs-sm); }
    .ab-status[data-status='enabled'] { color: var(--success); }
    .ab-status[data-status='needs-permission'],
    .ab-status[data-status='failed'] { color: var(--danger); }
    .ab-meta { margin: 0; font-size: var(--fs-xs); color: var(--ro-muted); }
    .ab-actions { display: flex; flex-wrap: wrap; gap: 6px; }
  `,
})
/** 顯示設定視窗的備份狀態及操作。 */
export class AutoBackupSettingsComponent {
  readonly backup = inject(AutoBackupService);
  /** 呼叫端可覆寫不支援時的說明。 */
  readonly unsupportedMessage = input<string | null>(null);

  protected readonly state = this.backup.view;

  protected readonly statusKey = computed(() => {
    switch (this.state().status) {
      case AutoBackupStatus.Enabled:
        return 'settings.backup.active';
      case AutoBackupStatus.NeedsPermission:
        return 'settings.backup.needsPermission';
      case AutoBackupStatus.Failed:
        return 'settings.backup.writeFailed';
      default:
        return 'settings.backup.unconfigured';
    }
  });


}
