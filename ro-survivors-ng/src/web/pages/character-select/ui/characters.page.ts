import { activeAdvancement, advancedJobNameKey } from '@game/characters';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import {
  ACHIEVEMENT_CATALOG, normalizeAccountStash, wornCosmetics, type CosmeticCollection, type WornCosmetics,
} from '@game/inventory';
import { CharacterRepository } from '@web/adapters/character';
import { resolveStageBannerUrl } from '@web/adapters/assets';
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
import { ROOM_TRIAL } from '@web/shared/room-trial';
import { createUuidV4 } from '@web/shared/uuid';
import { RoBrandComponent, RoButtonDirective, RoWindowComponent } from '@web/ui/controls';
import { EntryBackdropComponent } from '@web/ui/entry-backdrop';
import { EntryToolbarComponent } from '@web/ui/entry-toolbar';
import { OptionsComponent } from '@web/ui/options';
import { MonsterPortraitComponent, ProfileBarComponent } from '../panels/profile-bar';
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
    MonsterPortraitComponent,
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
  private readonly injector = inject(Injector);
  private readonly repository = inject(CharacterRepository);
  private readonly presets = inject(LocalPresetRepository);
  private readonly router = inject(Router);
  private readonly i18n = inject(TranslateService);
  private readonly showLegacyZenyNotice = injectLegacyZenyNotice();
  private readonly renameDialog = viewChild.required<ElementRef<HTMLDialogElement>>('renameDialog');
  private readonly deleteDialog = viewChild.required<ElementRef<HTMLDialogElement>>('deleteDialog');
  private readonly wiki = viewChild.required<ElementRef<HTMLDialogElement>>('wiki');
  private readonly rosterGrid = viewChild<ElementRef<HTMLElement>>('rosterGrid');
  private readonly moreTrigger = viewChild<ElementRef<HTMLButtonElement>>('moreTrigger');
  private readonly createTrigger = viewChild<ElementRef<HTMLButtonElement>>('createTrigger');
  private readonly cancelMove = viewChild<ElementRef<HTMLButtonElement>>('cancelMove');
  private readonly moreDialog = viewChild.required<ElementRef<HTMLDialogElement>>('moreDialog');
  private dragging = false;
  protected readonly roomTrial = ROOM_TRIAL;
  protected readonly fieldScene = resolveStageBannerUrl('prontera');
  protected readonly locale = this.i18n.locale;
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

  /** 進入選角頁時讀取本機名單，並處理從其他頁面帶入的百科定位。 */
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

  /** 保留角色選擇對女性職業名稱的偏好。 */
  protected jobLabel(character: CharacterV1): string {
    const route = activeAdvancement(character);
    if (route) return this.i18n.t(advancedJobNameKey(route));
    const id = character.promotion ?? (character.job === 'novice' ? JobId.Swordsman : character.job);
    const job = getJob(id);
    return job ? this.i18n.t(jobTranslationKey(job, character.look.gender === 'f' && job.femaleNameKey ? 'femaleName' : 'name')) : id;
  }

  /** 從帳號收藏取得指定角色的已穿戴外觀，供名單及選角預覽共用。 */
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

  protected readonly visibleSlots = computed(() => this.moving()
    ? this.slots()
    : this.slots().filter(item => item.character));

  /** 在一般模式選角，在移動模式以指定格位完成放置或交換。 */
  protected pick(slot: number): void {
    if (this.loadingFailed() || this.navigating()) return;
    const moving = this.moving();
    if (!moving) {
      this.selectedSlot.set(slot);
      return;
    }
    if (this.movingCharacter()?.slot !== slot) this.moveTo(moving, slot);
  }

  /** 用桌面拖曳開始移動，讓所有可放置的格位都能成為落點。 */
  protected beginDrag(event: DragEvent, character: CharacterV1 | undefined): void {
    if (!character || !event.dataTransfer || this.moving() || this.loadingFailed() || this.navigating()) {
      event.preventDefault();
      return;
    }
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData(dragCharacterType, character.id);
    this.dragging = true;
    this.moving.set(character.id);
  }

  /** 只接受由本頁面開始的角色拖曳。 */
  protected acceptDrag(event: DragEvent): void {
    if (this.dragging && event.dataTransfer?.types.includes(dragCharacterType)) event.preventDefault();
  }

  /** 將拖曳中的角色放入目前欄位。 */
  protected drop(event: DragEvent, slot: number): void {
    const characterId = event.dataTransfer?.getData(dragCharacterType);
    if (!this.dragging || !characterId || characterId !== this.moving()) return;
    event.preventDefault();
    this.pick(slot);
  }

  /** 拖曳離開名單或未完成放置時，返回一般選角模式。 */
  protected finishDrag(): void {
    if (!this.dragging) return;
    this.dragging = false;
    if (this.moving()) this.cancelMovement();
  }

  /** 儲存角色在名單中的新欄位。 */
  private moveTo(characterId: string, slot: number): void {
    try {
      const characters = this.repository.read();
      if (!characters.some(({ id }) => id === characterId)) return;
      this.repository.save(moveCharacter(characters, characterId, slot));
      this.refresh(characterId);
      this.focusCurrent();
    } catch {
      this.error.set('global.saveChangesFailed');
    }
  }

  /** 保留原有創角流程，將新角色放入編號最小的可用欄位。 */
  protected openCreation(): void {
    if (this.loadingFailed() || this.moving() || this.navigating()) return;
    const vacant = this.slots().find(({ character }) => !character);
    if (!vacant) return;
    this.creationError.set('');
    this.creating.set(vacant.slot);
  }

  /** 建立角色並保存初始裝備。試玩首次進城時直接開啟隊長。 */
  protected add(draft: CharacterDraft): void {
    try {
      const stored = this.repository.read();
      const stash = readStash(this.storage, stored);
      const created = createCharacter(draft, {
        characters: stored,
        id: createUuidV4(),
        createdAt: Date.now(),
      });
      const assigned = assignStarterGear(created, stash, createUuidV4);
      saveRosterWithStash(this.storage, [...stored, assigned.character], assigned.stash);
      this.creating.set(null);
      this.refresh(created.id);
      if (this.roomTrial) {
        this.repository.select(created.id);
        void this.router.navigate(['/town'], {
          queryParams: { characterId: created.id, roomDeparture: 1 },
        });
        return;
      }
      this.focusCurrent();
    } catch {
      this.creationError.set('character.create.failed');
    }
  }

  /** 開啟作用於目前角色的操作選單，並依可用空間放置桌面視窗。 */
  protected openMore(): void {
    const trigger = this.moreTrigger()?.nativeElement;
    const dialog = this.moreDialog().nativeElement;
    if (!trigger || !this.selected() || this.moving() || this.loadingFailed() || this.navigating()) return;
    dialog.showModal();
    const rect = trigger.getBoundingClientRect();
    const viewport = dialog.ownerDocument.documentElement;
    const left = Math.max(12, Math.min(rect.right + 7, viewport.clientWidth - dialog.offsetWidth - 12));
    const top = Math.max(12, Math.min(rect.top + 4, viewport.clientHeight - dialog.offsetHeight - 12));
    dialog.style.setProperty('--more-left', `${left}px`);
    dialog.style.setProperty('--more-top', `${top}px`);
  }

  /** 切換成格位檢視，讓鍵盤可直接開始選擇目的地。 */
  protected startMove(): void {
    const selected = this.selected();
    if (!selected || this.loadingFailed() || this.navigating()) return;
    this.moving.set(selected.id);
    this.error.set('');
    afterNextRender(() => {
      const target = this.rosterGrid()?.nativeElement.querySelector<HTMLButtonElement>('.slot:not(.moving)');
      (target ?? this.cancelMove()?.nativeElement)?.focus();
    }, { injector: this.injector });
  }

  /** 離開格位檢視並回到目前角色的操作入口。 */
  protected cancelMovement(): void {
    this.dragging = false;
    this.moving.set(null);
    this.focusCurrent();
  }

  /** Escape 從沒有對話框的格位檢視回到一般選角。 */
  protected cancelMovementFromKeyboard(event: Event): void {
    if (!this.moving() || (event.target as Element | null)?.closest?.('dialog[open]')) return;
    event.preventDefault();
    this.cancelMovement();
  }

  /** 在名單更新後還原焦點。空清單回到建立角色入口。 */
  private focusCurrent(): void {
    afterNextRender(() => {
      (this.moreTrigger()?.nativeElement ?? this.createTrigger()?.nativeElement)?.focus({ preventScroll: true });
    }, { injector: this.injector });
  }

  /** 依職業與等級重新排列角色欄位。 */
  protected sort(): void {
    if (this.characters().length < 2 || this.moving() || this.loadingFailed() || this.navigating()) return;
    const selected = this.selected()?.id ?? null;
    try {
      this.repository.save(sortCharacters(this.repository.read()));
      this.refresh(selected);
    } catch {
      this.error.set('global.saveChangesFailed');
    }
  }

  /** 開啟預填現有名稱的改名表單。 */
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

  /** 請玩家確認要刪除的角色，取消按鈕取得初始焦點。 */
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
      this.focusCurrent();
    } catch {
      this.dialogError.set('global.saveChangesFailed');
    }
  }

  /** 進入城鎮前檢查所選角色的初始裝備，並防止重複啟動。 */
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
        const assigned = assignStarterGear(hero, stash, createUuidV4);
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

  /** 關閉百科並清除外部路由帶入的定位資訊。 */
  protected closeWiki(event?: Event): void {
    event?.preventDefault();
    this.wiki().nativeElement.close();
    this.showWiki.set(false);
    this.wikiVisit.set(undefined);
  }

  /** 名單為空時從第 0 格開始，否則選最前面的已用格位。 */
  private firstSlot(characters: readonly CharacterV1[]): number {
    return characters.length ? Math.min(...characters.map(({ slot }) => slot)) : 0;
  }
}
