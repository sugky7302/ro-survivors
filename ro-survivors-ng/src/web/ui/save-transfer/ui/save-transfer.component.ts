import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { getJob, jobTranslationKey, JobId } from '@game/jobs';
import { EQUIPMENT_SLOTS } from '@game/items';
import { getEquipmentById } from '@game/equipment';
import type { CharacterV1 } from '@game/characters';
import { MAX_SAVE_BYTES, MAX_CODE_LENGTH, MissingSaveParts, saveV1Filename, type GameSave } from '@game';
import { localeKeySegment, TranslatePipe, TranslateService } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { RoButtonDirective, RoWindowComponent } from '@web/ui/controls';
import {
  BackupIncomplete, PendingForgeExportError, SaveHistory, createFullTransferSave, decodeSaveCode,
  importWithHistory, previewTransferSave, readTransferSave, saveManualSnapshot,
} from '@web/adapters/save-transfer';
import { SaveCodeComponent } from './save-code.component';
import {
  type ForgeV1Difference, type SaveSnapshot, buildSavePreviewCounts, previewCharacters, previewGear,
  readSnapshot, SnapshotReason, previewMigration,
} from '@game/inventory';

/** 選角存檔視窗的操作。只有匯入、轉換與還原確認可以取代進度。 */
const TransferIntent = {
  Migrate: 'migrate', Export: 'export', Full: 'full', Import: 'import', Restore: 'restore', History: 'history', Paste: 'paste',
} as const;
/** 區分預覽來源及確認動作。 */
type TransferIntent = (typeof TransferIntent)[keyof typeof TransferIntent];

// 匯出預覽的原有詞彙覆蓋。這七件道具在原有匯出預覽使用特別的整行譯文。
const saveEquipmentLines = new Set([1252, 1253, 1377, 1528, 2353, 13011, 13303]);

@Component({
  selector: 'app-save-transfer',
  imports: [SaveCodeComponent, RoButtonDirective, RoWindowComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './save-transfer.component.html',
  styleUrl: './save-transfer.component.css',
})
/** 提供存檔匯入與匯出的預覽和確認流程。 */
export class SaveTransferComponent {
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly document = inject(DOCUMENT);
  private readonly i18n = inject(TranslateService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('preview');
  private readonly urls = new Set<string>();
  private readonly destroy = inject(DestroyRef);

  readonly imported = output<void>();
  protected readonly busy = signal(false);
  private readonly history = inject(SaveHistory);
  protected readonly intent = signal<TransferIntent>(TransferIntent.Export);
  protected readonly exporting = computed(() => this.intent() === TransferIntent.Export || this.intent() === TransferIntent.Full);
  protected readonly showCode = signal(false);
  protected readonly codeLimit = MAX_CODE_LENGTH;
  protected readonly missing = signal('');
  protected readonly records = signal<readonly SaveSnapshot[]>([]);
  protected readonly rows = computed(() => this.records().map(record => {
    const archive = readSnapshot(record);
    const characters = previewCharacters(archive);
    return { record, archive, count: characters.length, first: characters[0]?.name };
  }));
  protected readonly migration = signal<ReturnType<typeof previewMigration>>(undefined);
  protected readonly shardLines = computed(() => Object.entries(this.migration()?.gains ?? {}));
  private originalData = '';
  protected readonly save = signal<GameSave | null>(null);
  protected readonly message = signal('');
  protected readonly differences = signal<readonly ForgeV1Difference[]>([]);
  protected readonly backup = signal<{ url: string; filename: string } | null>(null);
  protected readonly characters = computed(() => previewCharacters(this.save()));
  private readonly gear = computed(() => previewGear(this.save(), this.characters()));
  /** 原作概況列（角色、未完成關卡、裝備、卡片、寵物、外觀）。 */
  protected readonly summary = computed(() => buildSavePreviewCounts(this.save()));
  protected readonly title = computed(() => this.showCode() ? 'character.save.code' : {
    migrate: 'character.save.migrate',
    full: 'equipment.forge.fullBackup',
    export: 'equipment.forge.compatibleExport',
    import: 'character.save.import',
    restore: 'character.save.restore',
    paste: 'character.save.pasteCode',
    history: 'character.save.history',
  }[this.intent()]);

  /** 載入匯出介面用的裝備文字。 */
  constructor() {
    void this.i18n.preloadDomains(['equipment']);
    this.destroy.onDestroy(() => this.releaseUrls());
  }

  /** 只預覽本機資料。完整備份與取代均由玩家確認後執行。 */
  protected requestMigration(): void {
    if (this.busy()) return;
    this.open(TransferIntent.Migrate);
    try {
      const source = createFullTransferSave(this.storage, new Date());
      const result = previewMigration(source);
      if (!result) {
        this.message.set('character.save.noMigration');
        return;
      }
      this.originalData = JSON.stringify(source.data);
      this.migration.set(result);
      this.save.set(result.save);
    } catch {
      this.message.set('character.save.migrationBlocked');
    }
  }

  /** 開啟匯出預覽，預先備妥原作相容的角色進度。 */
  protected requestExport(intent: typeof TransferIntent.Export | typeof TransferIntent.Full = TransferIntent.Export): void {
    if (this.busy()) return;
    this.open(intent);
    try {
      if (intent === TransferIntent.Full) {
        this.save.set(createFullTransferSave(this.storage, new Date()));
      } else {
        const preview = previewTransferSave(this.storage, new Date());
        this.save.set(preview.save);
        this.differences.set(preview.differences);
      }
    } catch (error) {
      this.message.set(error instanceof PendingForgeExportError
        ? 'equipment.forge.exportBlocked' : 'character.save.exportFailed');
    }
  }

  /** 讀取使用者選擇的存檔並顯示匯入預覽。 */
  protected async readFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.busy()) return;
    this.busy.set(true);
    try {
      if (file.size > MAX_SAVE_BYTES) throw new Error('存檔超出大小限制。');
      const save = readTransferSave(await file.text());
      if (this.destroy.destroyed) return;
      this.open(TransferIntent.Import);
      this.save.set(save);
    } catch {
      if (this.destroy.destroyed) return;
      this.open(TransferIntent.Import);
      this.message.set('character.save.invalidFile');
    } finally {
      this.busy.set(false);
    }
  }

  /** 開啟輸入欄，讓玩家自行貼上文字，不讀取剪貼簿。 */
  protected paste(): void {
    if (!this.busy()) this.open(TransferIntent.Paste);
  }

  /** 在原輸入欄顯示錯誤，讓玩家補齊段落。只有驗證成功才進入確認畫面。 */
  protected async previewCode(input: string): Promise<void> {
    if (this.busy()) return;
    if (!input.trim()) {
      this.message.set('character.save.invalidCode');
      return;
    }
    this.busy.set(true);
    this.message.set('');
    try {
      const archive = await decodeSaveCode(input);
      if (this.destroy.destroyed) return;
      this.open(TransferIntent.Import);
      this.save.set(archive);
    } catch (error) {
      if (error instanceof MissingSaveParts) {
        this.missing.set(error.missing.join(', '));
        this.message.set('character.save.missing');
      } else {
        this.message.set('character.save.invalidCode');
      }
    } finally {
      this.busy.set(false);
    }
  }

  /** 開啟紀錄清單或加入完整備份。只有交易成功才更新清單。 */
  protected async loadHistory(reason?: typeof SnapshotReason.Manual): Promise<void> {
    if (this.busy()) return;
    if (!reason) {
      this.open(TransferIntent.History);
      this.records.set([]);
    }
    this.busy.set(true);
    this.message.set('');
    try {
      this.records.set(await (reason ? saveManualSnapshot(this.storage, this.history) : this.history.recent()));
      if (reason) this.message.set('character.save.saved');
    } catch {
      this.message.set('character.save.historyError');
    } finally {
      this.busy.set(false);
    }
  }

  /** 預覽已驗證的歷史紀錄，未確認前不變更任何進度。 */
  protected previewRecord(archive: GameSave): void {
    if (this.busy()) return;
    this.open(TransferIntent.Restore);
    this.save.set(archive);
  }

  /** 下載檔案，或等待備份完成後才取代進度。寫入期間不允許重複確認。 */
  protected async confirm(): Promise<void> {
    const save = this.save();
    if (!save || this.busy()) return;
    if (this.exporting()) {
      try {
        this.download(this.file(save, 'save'));
        this.close();
      } catch {
        this.save.set(null);
        this.message.set('character.save.exportFailed');
      }
      return;
    }
    const restoring = this.intent() === TransferIntent.Restore;
    this.busy.set(true);
    this.save.set(null);
    this.message.set('character.save.saving');
    try {
      if (this.intent() === TransferIntent.Migrate) {
        const current = createFullTransferSave(this.storage, new Date());
        if (JSON.stringify(current.data) !== this.originalData) throw new Error('預覽後存檔已變動。');
        readTransferSave(JSON.stringify(save));
      }
      await importWithHistory(this.storage, this.history, save, {
        reason: restoring ? SnapshotReason.Restore : SnapshotReason.Import,
        active: () => !this.destroy.destroyed && this.dialog().nativeElement.open,
        download: backup => {
          const file = this.file(backup, 'backup');
          this.backup.set(file);
          this.download(file);
        },
      });
      this.imported.emit();
      this.message.set(restoring ? 'character.save.restored' : 'character.save.imported');
    } catch (error) {
      this.message.set(error instanceof BackupIncomplete ? 'character.save.backupFailed' : 'character.save.importFailed');
    } finally {
      this.busy.set(false);
    }
  }

  /** 以目前語系呈現存檔原有的時間。 */
  protected date(save: GameSave): string {
    return new Date(save.exportedAt).toLocaleString(this.i18n.locale());
  }

  /** 顯示匯出及匯入預覽的職業名稱。 */
  protected job(character: CharacterV1): string {
    const job = getJob(character.promotion ?? (character.job === 'novice' ? JobId.Swordsman : character.job));
    return job ? this.i18n.t(jobTranslationKey(job)) : character.job;
  }

  /**
   * 原作 `describeEquipment`：清單每一行是「欄位名稱 · 道具名稱」（含精煉與詞條，
   * 由 `TranslateService.translate` 產生，與角色面板一致）。
   */
  protected equipment(character: CharacterV1): readonly string[] {
    const slots = new Set<string>(EQUIPMENT_SLOTS.map(({ id }) => id));
    return Object.entries(character.equipped ?? {}).flatMap(([slot, uid]) => {
      if (typeof uid !== 'string' || !uid) return [];
      const gear = this.gear().find((entry) => entry.uid === uid);
      if (!gear) return [];
      const label = slots.has(slot) ? this.i18n.t(`equipment.slot.${localeKeySegment(slot)}`) : slot;
      if (saveEquipmentLines.has(gear.itemId)) {
        return [this.i18n.t(`equipment.saveLine.${gear.itemId}`, { slot: label })];
      }
      const item = getEquipmentById(gear.itemId);
      const name = item ? this.i18n.t(`equipment.${item.id}.name`) : String(gear.itemId);
      return [`${label} · ${name}`];
    });
  }

  /** 寫入期間攔截取消，避免誤以為備份已取消。 */
  protected close(event?: Event): void {
    event?.preventDefault();
    if (this.busy()) return;
    this.dialog().nativeElement.close();
    this.records.set([]);
    this.showCode.set(false);
    this.save.set(null);
  }

  /** 重設上次操作的預覽與下載連結。 */
  private open(intent: TransferIntent): void {
    this.showCode.set(false);
    this.records.set([]);
    this.releaseUrls();
    this.intent.set(intent);
    this.originalData = '';
    this.migration.set(undefined);
    this.differences.set([]);
    this.save.set(null);
    this.message.set('');
    this.backup.set(null);
    if (!this.dialog().nativeElement.open) this.dialog().nativeElement.showModal();
  }

  /** 為兩種存檔格式提供可辨識的檔名，連結由視窗負責釋放。 */
  private file(save: GameSave, purpose: 'save' | 'backup') {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' }),
    );
    this.urls.add(url);
    const compatible = { ...save, format: 'ro-survivors-save', version: 1 } as const;
    const filename = saveV1Filename(compatible, purpose);
    return { url, filename: save.version === 2 ? filename.replace(/^ro-survivors-/, 'ro-survivors-standalone-') : filename };
  }

  /** 請求瀏覽器下載 JSON，失敗時仍移除臨時連結。 */
  private download(file: { url: string; filename: string }): void {
    const link = this.document.createElement('a');
    link.href = file.url;
    link.download = file.filename;
    this.document.body.append(link);
    try {
      link.click();
    } finally {
      link.remove();
    }
  }

  /** 清除這個視窗所建立的暫存網址。 */
  private releaseUrls(): void {
    for (const url of this.urls) URL.revokeObjectURL(url);
    this.urls.clear();
  }
}
