/**
 * 設定畫面的「自動備份」區塊（原作沒有的新功能）。
 * 顯示目前狀態、選擇資料夾、重新啟用與停用；不支援 File System Access API 時說明改用匯出存檔。
 */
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
        <b>{{ 'Copia de seguridad automática' | translate }}</b>
        <small>{{ 'Guarda tu partida en una carpeta de tu ordenador' | translate }}</small>
      </header>

      @if (!backup.supported()) {
        <p class="ab-note">{{ unsupportedKey() | translate }}</p>
      } @else {
        <p class="ab-status" [attr.data-status]="state().status">{{ statusKey() | translate }}</p>
        @if (state().folderName; as folder) {
          <p class="ab-meta">
            {{ 'Carpeta: {name}' | translate: { name: folder } }}
            @if (state().lastBackupAt; as at) {
              <span> · {{ 'Última copia: {time}' | translate: { time: (at | date: 'short') ?? '' } }}</span>
            }
          </p>
        }

        <div class="ab-actions">
          <button roButton type="button" data-testid="auto-backup-choose" (click)="backup.chooseFolder()">
            {{ (state().folderName ? 'Cambiar carpeta' : 'Elegir carpeta de copia') | translate }}
          </button>
          @if (backup.needsPermission()) {
            <button
              roButton
              type="button"
              variant="primary"
              data-testid="auto-backup-reauthorize"
              (click)="backup.reauthorize()"
            >
              {{ 'Reactivar la copia automática' | translate }}
            </button>
          }
          @if (state().folderName) {
            <button roButton type="button" data-testid="auto-backup-disable" (click)="backup.disable()">
              {{ 'Desactivar la copia automática' | translate }}
            </button>
          }
        </div>

        <p class="ab-note">
          {{ 'Si pierdes la partida, usa «Importar partida» en la selección de personaje y elige el archivo de la carpeta de copia.' | translate }}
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
export class AutoBackupSettingsComponent {
  readonly backup = inject(AutoBackupService);
  /** 呼叫端可覆寫不支援時的說明。 */
  readonly unsupportedMessage = input<string | null>(null);

  protected readonly state = this.backup.view;

  protected readonly statusKey = computed(() => {
    switch (this.state().status) {
      case 'enabled':
        return 'Activa';
      case 'needs-permission':
        return 'Necesita permiso para volver a escribir';
      case 'failed':
        return 'No se pudo escribir la copia';
      default:
        return 'Sin configurar';
    }
  });

  protected readonly unsupportedKey = computed(
    () =>
      this.unsupportedMessage()
      ?? 'Este navegador no permite elegir una carpeta. Usa «Exportar partida» en la selección de personaje.',
  );
}
