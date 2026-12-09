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
import { getJob, jobTranslationKey, JobId } from '@entities/job';
import { EQUIPMENT_SLOTS, getEquipmentById } from '@entities/item';
import type { CharacterV1 } from '@entities/character';
import { MAX_SAVE_BYTES, SAVE_CHARACTERS_KEY, saveV1Filename, type GameSave } from '@entities/save-game';
import { runSnapshotKey } from '@entities/run-session';
import { localeKeySegment, TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import { RoButtonDirective, RoWindowComponent } from '@shared/ui';
import { PendingForgeExportError, createFullTransferSave, previewTransferSave, readTransferSave, transferBackup } from '../model/transfer-save';
import type { ForgeV1Difference } from '../model/forge-transfer';
import { buildSavePreviewCounts, previewCharacters, previewGear } from '../model/preview.rules';

// 匯出預覽的原有詞彙覆蓋。這七件道具在原有匯出預覽使用特別的整行譯文。
const saveEquipmentLines = new Set([1252, 1253, 1377, 1528, 2353, 13011, 13303]);

@Component({
  selector: 'app-save-transfer',
  imports: [RoButtonDirective, RoWindowComponent, TranslatePipe],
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
  protected readonly intent = signal<'export' | 'full' | 'import'>('export');
  protected readonly save = signal<GameSave | null>(null);
  protected readonly message = signal('');
  protected readonly differences = signal<readonly ForgeV1Difference[]>([]);
  protected readonly backup = signal<{ url: string; filename: string } | null>(null);
  protected readonly characters = computed(() => previewCharacters(this.save()));
  private readonly gear = computed(() => previewGear(this.save(), this.characters()));
  /** 原作概況列（角色、未完成關卡、裝備、卡片、寵物、外觀）。 */
  protected readonly summary = computed(() => buildSavePreviewCounts(this.save()));
  protected readonly title = computed(() =>
    this.intent() === 'full' ? 'equipment.forge.fullBackup'
      : this.intent() === 'export' ? 'equipment.forge.compatibleExport' : 'character.save.import',
  );

  /** 載入匯出介面用的裝備文字。 */
  constructor() {
    void this.i18n.preloadDomains(['equipment']);
    this.destroy.onDestroy(() => this.releaseUrls());
  }

  /** 開啟匯出預覽，預先備妥原作相容的角色進度。 */
  protected requestExport(full = false): void {
    this.open(full ? 'full' : 'export');
    try {
      if (full) {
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
      this.open('import');
      this.save.set(save);
    } catch {
      if (this.destroy.destroyed) return;
      this.open('import');
      this.message.set('character.save.invalidFile');
    } finally {
      this.busy.set(false);
    }
  }

  /** 下載匯出檔，或先下載備份再匯入存檔。 */
  protected confirm(): void {
    const save = this.save();
    if (!save) return;
    try {
      if (this.intent() !== 'import') {
        this.download(this.file(save, 'save'));
        this.close();
        return;
      }
      this.save.set(null);
      transferBackup(this.storage, save, new Date(), (backup) => {
        const file = this.file(backup, 'backup');
        this.backup.set(file);
        this.download(file);
      });
      this.imported.emit();
      this.message.set('character.save.imported');
    } catch {
      this.message.set(
        this.intent() !== 'import'
          ? 'character.save.exportFailed'
          : 'character.save.importFailed',
      );
    }
    this.save.set(null);
  }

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

  protected close(event?: Event): void {
    event?.preventDefault();
    this.dialog().nativeElement.close();
    this.save.set(null);
  }

  private open(intent: 'export' | 'full' | 'import'): void {
    this.releaseUrls();
    this.intent.set(intent);
    this.differences.set([]);
    this.save.set(null);
    this.message.set('');
    this.backup.set(null);
    if (!this.dialog().nativeElement.open) this.dialog().nativeElement.showModal();
  }

  private file(save: GameSave, purpose: 'save' | 'backup') {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' }),
    );
    this.urls.add(url);
    const compatible = { ...save, format: 'ro-survivors-save', version: 1 } as const;
    const filename = saveV1Filename(compatible, purpose);
    return { url, filename: save.version === 2 ? filename.replace(/^ro-survivors-/, 'ro-survivors-standalone-') : filename };
  }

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

  private releaseUrls(): void {
    for (const url of this.urls) URL.revokeObjectURL(url);
    this.urls.clear();
  }
}
