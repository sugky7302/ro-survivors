import { activeAdvancement, advancedJobNameKey } from '@game/characters';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import {
  ACHIEVEMENT_CATALOG, normalizeAccountStash, wornCosmetics, type CosmeticCollection, type WornCosmetics,
} from '@game/inventory';
import { CharacterRepository } from '@web/adapters/character';
import {
  characterNameError, createCharacter, MAX_CHARACTERS, moveCharacter, normalizeCharacter, renameCharacter,
  sortCharacters, type CharacterDraft, type CharacterV1,
} from '@game/characters';
import { getJob, jobTranslationKey, JobId } from '@game/jobs';
import { CharacterCreateComponent } from '../panels/character-create';
import { preserveStageGearAccess } from '@web/ui/inspect-gear';
import { LocalPresetRepository } from '@web/adapters/loadout-presets';
import { injectLegacyZenyNotice, SaveTransferComponent } from '@web/ui/save-transfer';
import { InstallPrompt } from '@web/adapters/settings';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { RoBrandComponent, RoButtonDirective, RoWindowComponent } from '@web/ui/controls';
import { EntryBackdropComponent } from '@web/ui/entry-backdrop';
import { EntryToolbarComponent } from '@web/ui/entry-toolbar';
import { OptionsComponent } from '@web/ui/options';
import { ProfileBarComponent } from '../panels/profile-bar';
import { WIKI_TRANSLATION_DOMAINS, WikiDialogComponent, type WikiVisit } from '@web/ui/wiki';
import {
  assignStarterGear,
  deleteRosterCharacter,
  profileProgress,
  readCosmetics,
  readStash,
  saveRosterWithStash,
} from '../model/roster-progress';
import { SlotCharacterPreviewComponent } from './slot-character-preview.component';

const dragCharacterType = 'text/x-ro-char';

const renameErrors = {
  'invalid-name': 'character.name.invalid',
  'blocked-name': 'character.name.blocked',
  'duplicate-name': 'character.name.duplicate',
};

@Component({
  selector: 'app-characters-page',
  imports: [
    CharacterCreateComponent,
    SlotCharacterPreviewComponent,
    SaveTransferComponent,
    EntryBackdropComponent,
    EntryToolbarComponent,
    OptionsComponent,
    ProfileBarComponent,
    WikiDialogComponent,
    RoBrandComponent,
    RoButtonDirective,
    RoWindowComponent,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './characters.page.html',
  styleUrl: './characters.page.css',
})
/** 管理角色欄位及進入廣場的流程。 */
export class CharactersComponent {
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly repository = inject(CharacterRepository);
  private readonly presets = inject(LocalPresetRepository);
  private readonly router = inject(Router);
  private readonly i18n = inject(TranslateService);
  private readonly showLegacyZenyNotice = injectLegacyZenyNotice();
  private readonly renameDialog = viewChild.required<ElementRef<HTMLDialogElement>>('renameDialog');
  private readonly deleteDialog = viewChild.required<ElementRef<HTMLDialogElement>>('deleteDialog');
  private readonly wiki = viewChild.required<ElementRef<HTMLDialogElement>>('wiki');
  protected readonly maximum = MAX_CHARACTERS;
  protected readonly achievementMaximum = ACHIEVEMENT_CATALOG.length;
  protected readonly characters = signal<readonly CharacterV1[]>([]);
  protected readonly stash = signal(normalizeAccountStash());
  protected readonly cosmetics = signal<CosmeticCollection>({ owned: [], worn: {} });
  protected readonly profile = signal<{ count: number; dyes: readonly (number | string)[] }>({
    count: 0,
    dyes: [],
  });
  protected readonly selectedSlot = signal(0);
  protected readonly moving = signal<string | null>(null);
  protected readonly creating = signal<number | null>(null);
  protected readonly options = signal(false);
  protected readonly showWiki = signal(false);
  protected readonly wikiVisit = signal(this.router.currentNavigation()?.extras.state?.['wikiVisit'] as WikiVisit | undefined);
  protected readonly error = signal('');
  protected readonly dialogError = signal('');
  protected readonly creationError = signal('');
  protected readonly renameValue = signal('');
  protected readonly loadingFailed = signal(false);
  protected readonly navigating = signal(false);
  protected readonly selected = computed(() =>
    this.characters().find(({ slot }) => slot === this.selectedSlot()),
  );
  protected readonly movingCharacter = computed(() => {
    const id = this.moving();
    return id ? this.characters().find((entry) => entry.id === id) : undefined;
  });
  protected readonly slots = computed(() => {
    const stored = new Map(this.characters().map((character) => [character.slot, character]));
    return Array.from({ length: MAX_CHARACTERS }, (_, slot) => ({
      slot,
      character: stored.get(slot),
    }));
  });

  constructor() {
    inject(InstallPrompt);
    // 照原作 jA()：每次進入角色列表預設選取「欄位編號最小且有角色」的那一格。
    afterNextRender(() => {
      this.refresh();
      if (this.wikiVisit()) void this.openWiki();
    });
  }

  /** 重新讀取角色與帳號資料，並保留指定的選取。 */
  protected refresh(preferredId: string | null = null): void {
    try {
      const stored = this.repository.read();
      this.showLegacyZenyNotice();
      const stash = readStash(this.storage, stored);
      const characters = preserveStageGearAccess(this.storage, stored, stash);
      this.characters.set(characters);
      this.stash.set(stash);
      this.cosmetics.set(readCosmetics(this.storage));
      this.profile.set(profileProgress(this.storage, characters));
      this.loadingFailed.set(false);
      this.error.set('');
      this.moving.set(null);
      const preferred = preferredId ? characters.find(({ id }) => id === preferredId) : undefined;
      this.selectedSlot.set(preferred?.slot ?? this.firstSlot(characters));
    } catch {
      this.loadingFailed.set(true);
      this.error.set('global.saveLoadFailed');
    }
  }

  protected bodyKey(character: CharacterV1): JobId {
    return character.promotion ?? (character.job === 'novice' ? JobId.Swordsman : character.job);
  }

  /** 保留角色選擇對女性職業名稱的偏好。 */
  protected jobLabel(character: CharacterV1): string {
    const route = activeAdvancement(character);
    if (route) return this.i18n.t(advancedJobNameKey(route));
    const id = this.bodyKey(character);
    const job = getJob(id);
    return job ? this.i18n.t(jobTranslationKey(job, character.look.gender === 'f' && job.femaleNameKey ? 'femaleName' : 'name')) : id;
  }

  protected wornFor(character: CharacterV1): WornCosmetics {
    return wornCosmetics(this.cosmetics(), character.id);
  }

  /** 依遊玩時間選擇時分或分鐘的譯文。 */
  protected playTime(character: CharacterV1): string {
    const minutes = Math.floor((character.record.totalTime ?? 0) / 60);
    return minutes >= 60
      ? this.i18n.t('character.select.timeHoursMinutes', { h: Math.floor(minutes / 60), m: minutes % 60 })
      : this.i18n.t('character.select.timeMinutes', { m: minutes });
  }

  protected pick(slot: number): void {
    const moving = this.moving();
    if (!moving) {
      this.selectedSlot.set(slot);
      return;
    }
    this.moveTo(moving, slot);
  }

  protected beginDrag(event: DragEvent, character: CharacterV1 | undefined): void {
    if (!character || !event.dataTransfer) return;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData(dragCharacterType, character.id);
  }

  protected acceptDrag(event: DragEvent): void {
    if (event.dataTransfer?.types.includes(dragCharacterType)) event.preventDefault();
  }

  protected drop(event: DragEvent, slot: number): void {
    const characterId = event.dataTransfer?.getData(dragCharacterType);
    if (!characterId) return;
    event.preventDefault();
    this.moveTo(characterId, slot);
  }

  /** 儲存角色在名單中的新欄位。 */
  private moveTo(characterId: string, slot: number): void {
    try {
      const characters = this.repository.read();
      if (!characters.some(({ id }) => id === characterId)) return;
      this.repository.save(moveCharacter(characters, characterId, slot));
      this.refresh(characterId);
    } catch {
      this.error.set('global.saveChangesFailed');
    }
  }

  protected openCreation(): void {
    if (this.selected() || this.loadingFailed() || this.moving()) return;
    this.creationError.set('');
    this.creating.set(this.selectedSlot());
  }

  /** 建立單機角色並保存初始裝備。 */
  protected add(draft: CharacterDraft): void {
    try {
      const stored = this.repository.read();
      const stash = readStash(this.storage, stored);
      const nextId = () => globalThis.crypto.randomUUID();
      const created = createCharacter(draft, {
        characters: stored,
        id: nextId(),
        createdAt: Date.now(),
      });
      const assigned = assignStarterGear(created, stash, nextId);
      saveRosterWithStash(this.storage, [...stored, assigned.character], assigned.stash);
      this.creating.set(null);
      this.refresh(created.id);
    } catch {
      this.creationError.set('character.create.failed');
    }
  }

  protected startMove(): void {
    this.moving.set(this.moving() ? null : (this.selected()?.id ?? null));
  }

  /** 依職業與等級重新排列角色欄位。 */
  protected sort(): void {
    const selected = this.selected()?.id ?? null;
    try {
      this.repository.save(sortCharacters(this.repository.read()));
      this.refresh(selected);
    } catch {
      this.error.set('global.saveChangesFailed');
    }
  }

  protected openRename(): void {
    const selected = this.selected();
    if (!selected) return;
    this.renameValue.set(selected.name);
    this.dialogError.set('');
    this.renameDialog().nativeElement.showModal();
  }

  /** 驗證並儲存新角色名稱。 */
  protected confirmRename(event: Event): void {
    event.preventDefault();
    const selected = this.selected();
    if (!selected) return;
    try {
      const stored = this.repository.read();
      const error = characterNameError(this.renameValue(), stored, selected.id);
      if (error) {
        this.dialogError.set(renameErrors[error]);
        return;
      }
      this.repository.save(renameCharacter(stored, selected.id, this.renameValue()));
      this.renameDialog().nativeElement.close();
      this.refresh(selected.id);
    } catch {
      this.dialogError.set('global.saveChangesFailed');
    }
  }

  protected openDelete(): void {
    if (!this.selected()) return;
    this.dialogError.set('');
    this.deleteDialog().nativeElement.showModal();
  }

  /** 刪除已確認的角色及其配裝。 */
  protected confirmDelete(): void {
    const selected = this.selected();
    if (!selected) return;
    try {
      const stored = this.repository.read();
      deleteRosterCharacter(this.storage, stored, readStash(this.storage, stored), selected.id,
        (id) => this.presets.deleteByCharacterId(id));
      this.deleteDialog().nativeElement.close();
      this.refresh();
    } catch {
      this.dialogError.set('global.saveChangesFailed');
    }
  }

  /** 準備選定角色並進入廣場。 */
  protected async play(): Promise<void> {
    const selected = this.selected();
    if (!selected || this.moving() || this.navigating() || this.loadingFailed()) return;
    this.navigating.set(true);
    try {
      if (!selected.starterGiven || (selected.promotion ?? selected.job) === JobId.SoulLinker) {
        const stored = this.repository.read();
        const current = stored.find(({ id }) => id === selected.id);
        if (!current) return;
        const hero = normalizeCharacter(current);
        const stash = readStash(this.storage, stored);
        const assigned = assignStarterGear(hero, stash, () => crypto.randomUUID());
        if (assigned.character !== hero || assigned.stash !== stash) {
          saveRosterWithStash(
            this.storage,
            stored.map((entry) => (entry.id === current.id ? assigned.character : entry)),
            assigned.stash,
          );
        }
      }
      this.repository.select(selected.id);
      if (!(await this.router.navigate(['/town'], { queryParams: { characterId: selected.id } }))) {
        this.error.set('character.select.startFailed');
      }
    } catch {
      this.error.set('character.select.startFailed');
    } finally {
      this.navigating.set(false);
    }
  }

  /** 載入百科語系後開啟視窗。 */
  protected async openWiki(): Promise<void> {
    await this.i18n.preloadDomains(WIKI_TRANSLATION_DOMAINS);
    this.showWiki.set(true);
    this.wiki().nativeElement.showModal();
  }

  protected closeWiki(event?: Event): void {
    event?.preventDefault();
    this.wiki().nativeElement.close();
    this.showWiki.set(false);
    this.wikiVisit.set(undefined);
  }

  private firstSlot(characters: readonly CharacterV1[]): number {
    return characters.length ? Math.min(...characters.map(({ slot }) => slot)) : 0;
  }
}
