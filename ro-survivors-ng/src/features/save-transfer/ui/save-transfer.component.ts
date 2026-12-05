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
import { getJob } from '@entities/job';
import { getEquipmentById } from '@entities/item';
import type { CharacterV1 } from '@entities/character';
import type { AccountStashV1 } from '@entities/account-stash';
import type { CosmeticCollection } from '@entities/cosmetics';
import type { PetCollection } from '@entities/pet';
import {
  createSaveV1,
  MAX_SAVE_BYTES,
  readProgressEntries,
  SAVE_CHARACTERS_KEY,
  saveV1Filename,
  serializeSaveV1,
} from '@entities/save-game';
import type { SaveV1 } from '@entities/save-game';
import { runSnapshotKey } from '@entities/run-session';
import { TranslateService } from '@shared/lib/i18n';
import { LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import { RoButtonDirective, RoWindowComponent } from '@shared/ui';
import { SaveTranslatePipe } from './save-translate.pipe';
import { readTransferSave, transferBackup } from '../model/transfer-save';

@Component({
  selector: 'app-save-transfer',
  imports: [RoButtonDirective, RoWindowComponent, SaveTranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './save-transfer.component.html',
  styleUrl: './save-transfer.component.css',
})
export class SaveTransferComponent {
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly document = inject(DOCUMENT);
  private readonly i18n = inject(TranslateService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('preview');
  private readonly urls = new Set<string>();
  private readonly destroy = inject(DestroyRef);

  readonly imported = output<void>();
  protected readonly busy = signal(false);
  protected readonly intent = signal<'export' | 'import'>('export');
  protected readonly save = signal<SaveV1 | null>(null);
  protected readonly message = signal('');
  protected readonly backup = signal<{ url: string; filename: string } | null>(null);
  protected readonly characters = computed(() => {
    const characters = this.save()?.data[SAVE_CHARACTERS_KEY] as readonly CharacterV1[] | undefined;
    return [...(characters ?? [])].sort((left, right) => left.slot - right.slot);
  });
  private readonly account = computed(
    () => this.save()?.data['ro-survivors.account.v1'] as AccountStashV1 | undefined,
  );
  private readonly gear = computed(
    () =>
      this.account()?.inventory ??
      this.characters().flatMap((character) => character.inventory ?? []),
  );
  protected readonly summary = computed(() => {
    const data = this.save()?.data;
    const cards = this.account()?.cards;
    const cardStores = cards
      ? [cards]
      : this.characters().map((character) => character.cards ?? {});
    return {
      runs: this.characters().filter((character) => data?.[runSnapshotKey(character.id)]).length,
      gear: this.gear().length,
      cards: cardStores.flatMap(Object.values).reduce((sum, count) => sum + count, 0),
      pets: Object.keys((data?.['ro-survivors.pets.v1'] as PetCollection | undefined)?.pets ?? {})
        .length,
      cosmetics:
        (data?.['ro-survivors.cosmetics.v1'] as CosmeticCollection | undefined)?.owned.length ?? 0,
    };
  });
  protected readonly title = computed(() =>
    this.intent() === 'export' ? 'Exportar partida' : 'Importar partida',
  );

  constructor() {
    this.destroy.onDestroy(() => this.releaseUrls());
  }

  protected requestExport(): void {
    this.open('export');
    try {
      this.save.set(createSaveV1(readProgressEntries(this.storage), new Date()));
    } catch {
      this.message.set('No se pudo exportar la partida.');
    }
  }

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
      this.message.set('Elige un archivo JSON de RO Survivors compatible.');
    } finally {
      this.busy.set(false);
    }
  }

  protected confirm(): void {
    const save = this.save();
    if (!save) return;
    try {
      if (this.intent() === 'export') {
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
      this.message.set('Partida importada.');
    } catch {
      this.message.set(
        this.intent() === 'export'
          ? 'No se pudo exportar la partida.'
          : 'No se pudo importar la partida.',
      );
    }
    this.save.set(null);
  }

  protected date(save: SaveV1): string {
    return new Date(save.exportedAt).toLocaleString(this.i18n.locale());
  }

  protected job(character: CharacterV1): string {
    return (
      getJob(character.promotion ?? (character.job === 'novice' ? 'swordsman' : character.job))
        ?.name ?? character.job
    );
  }

  protected equipment(character: CharacterV1): readonly string[] {
    return Object.values(character.equipped ?? {}).flatMap((uid) => {
      const item = this.gear().find((entry) => entry.uid === uid);
      return item ? [this.i18n.translate(getEquipmentById(item.itemId)?.name ?? String(item.itemId))] : [];
    });
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    this.dialog().nativeElement.close();
    this.save.set(null);
  }

  private open(intent: 'export' | 'import'): void {
    this.releaseUrls();
    this.intent.set(intent);
    this.save.set(null);
    this.message.set('');
    this.backup.set(null);
    if (!this.dialog().nativeElement.open) this.dialog().nativeElement.showModal();
  }

  private file(save: SaveV1, purpose: 'save' | 'backup') {
    const url = URL.createObjectURL(
      new Blob([serializeSaveV1(save)], { type: 'application/json' }),
    );
    this.urls.add(url);
    return { url, filename: saveV1Filename(save, purpose) };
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
