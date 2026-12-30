import { ROOM_TRIAL_TOWN } from '../../../model/room-trial';
import { activeAdvancement, advancedJobNameKey } from '@game/characters';
import { ExpeditionTabComponent } from './expedition-tab.component';
/**
 * 角色綜合面板主元件（web/pages/plaza/dialogs/character-panel，對齊原作 #charpanel）。
 * 依模式顯示等級、裝備評分與可用分頁。
 */

import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  model,
  output,
  signal,
  viewChild,
  ViewEncapsulation,
} from '@angular/core';
import {
  canRaiseStat, initialStats,
  remainingStatPoints,
  STAT_MINIMUM,
  type Character, type PrimaryStat, saveTalentLoadout, deleteTalentLoadout, validTalentLoadout,
} from '@game/characters';
import {
  computeCharacterGearScore,
  equipGearItem,
  getEquipmentById,
  hasNewEquipmentForCharacter, markEquipmentRead, moveEquippedCards, readForgeState, sellGearItem,
  stripAllEquippedGear, stripEquippedCards, unequipGearSlot,
  type ApplyPresetContext, type ApplyPresetResult,
  type ExpeditionSelection,
} from '@game/equipment';
import {
  ACHIEVEMENT_STORAGE_KEY,
  canEquipPet,
  COSMETICS_STORAGE_KEY,
  checkGearDiscard, discardGear, type GearInstance,
  expeditionBanishAccess,
  wornCosmetics as getWornCosmetics,
  normalizeAchievements,
  parseCosmeticCollection,
  parsePetCollection, PET_STORAGE_KEY,
  progressionDyes,
  setItemProtection, type AccountStash,
  type AchievementProgress,
  type CosmeticCollection,
  type EquipmentReference,
  type PetCollection,
  type WornCosmetics,
} from '@game/inventory';
import { EquipmentSlotId, socketCard, stripAllCards, unsocketCard } from '@game/items';
import { getJob, jobTranslationKey, type JobId } from '@game/jobs';
import {
  allocateTalent, deallocateTalent,
  getJobLineage, getRemainingTalentPoints, getTalentById, getTalentPointsBudget,
  getTotalSpentPoints, resetJobTalents,
} from '@game/skills';
import { bestClearedTowerFloor } from '@game/stages';
import { AssetManifestService } from '@web/adapters/assets';
import { CharacterRepository } from '@web/adapters/character';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import { isStylistLookAllowed } from '@web/adapters/manage-cosmetics';
import { progressRevision, readProgressValue } from '@web/adapters/save-game';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import {
  NpcShortcutComponent, OverlayHostComponent, OverlayService,
  RoButtonDirective,
  RoWindowComponent, type NpcShortcutRequest,
} from '@web/ui/controls';
import { equipmentNameKey } from '@web/ui/item';
import { LoadoutPresetsDialogComponent } from '@web/ui/loadout-presets';
import { CosmeticWardrobeComponent } from '@web/ui/manage-cosmetics';
import { PetRosterComponent } from '@web/ui/manage-pets';
import { gearCardSlots } from '../model/card-panel-details';
import type { CharacterPanelChangeEvent, CharacterPanelTab } from '../model/character-panel.types';
import { CardSocketPanelComponent } from './card-socket-panel.component';
import { CharacterHeaderComponent } from './character-header.component';
import { CardsTabComponent } from './cards-tab.component';
import { EquipTabComponent } from './equip-tab.component';
import { InvTabComponent } from './inv-tab.component';
import { StatsTabComponent } from './stats-tab.component';
import { TalentsTabComponent } from './talents-tab.component';

/** 管理廣場角色視窗的分頁、配裝操作與進度更新。 */
@Component({
  selector: 'ro-character-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  providers: [OverlayService],
  imports: [
    OverlayHostComponent,
    RoWindowComponent,
    CharacterHeaderComponent,
    RoButtonDirective,
    TranslatePipe,
    EquipTabComponent,
    InvTabComponent,
    CardsTabComponent,
    CardSocketPanelComponent,
    StatsTabComponent,
    TalentsTabComponent,
    ExpeditionTabComponent,
    LoadoutPresetsDialogComponent,
    CosmeticWardrobeComponent,
    PetRosterComponent,
    NpcShortcutComponent,
  ],
  host: {
    '(keydown.escape)': 'onNestedEscape($event)',
  },
  template: `
    @let equipment = activeTab() === 'equip';
    @let inventory = activeTab() === 'inv';
    @let album = activeTab() === 'cards';
    @let talents = activeTab() === 'talents';
    <ro-window
      class="panel-window"
      [class.cp-fixed-actions]="activeTab() === 'stats' || activeTab() === 'talents'"
      [class.cp-inventory]="inventory"
      [class.cp-equipment]="equipment"
      [class.cp-cards]="album"
      [class.cp-job]="talents"
    >
      <ro-character-header
        [title]="panelTitle()" [activeTab]="activeTab()" [hasNewEquip]="hasNewEquip()"
        [statPointsLeft]="statPointsLeft()" [talentPointsLeft]="talentPointsLeft()"
        [kafra]="stash().kafra" [totalGearScore]="totalGearScore()"
        (tabChange)="onTabChange($event)"
      >
        @if (talents) {
          <button characterHeaderAction type="button" class="cp-job-close"
            [attr.aria-label]="'global.close' | translate" (click)="closed.emit()">×</button>
        }
      </ro-character-header>

      <div class="cp-tab-body">
        @switch (activeTab()) {
          @case ('expedition') {
            <ro-expedition-tab [character]="character()" [stash]="stash()"
              [unlocked]="banishUnlocked()" [(draft)]="expeditionDraft"
              (presets)="presetsOpen.set(true)" (apply)="applyExpedition($event)" />
          }
          @case ('equip') {
            <ro-equip-tab
              [socketPanel]="socketGear() ? socketPanel : null"
              [character]="character()"
              [stash]="stash()"
              [otherCharacters]="otherCharacters()"
              [wornCosmetics]="effectiveWorn()"
              (equipItem)="onEquipToSlot($event.uid, $event.slotId)"
              (unequipSlot)="onUnequipSlot($event)"
              (selectedSlotChanged)="resetSocketPanel()"
              (stripAll)="onStripAll()"
              (stripEquippedCards)="onStripEquippedCards($event)"
              (stripGearCards)="confirmStripGearCards($event)"
              (readGear)="onReadGear($event)"
              (openSocketCards)="openSocketPanel($event)"
            />
          }
          @case ('inv') {
            <ro-inv-tab
              [socketPanel]="socketGear() ? socketPanel : null"
              [character]="character()"
              [stash]="stash()"
              [otherCharacters]="otherCharacters()"
              (equipItem)="onEquipToSlot($event.uid, $event.slotId)"
              (unequipItem)="onUnequipItem($event)"
              (toggleProtect)="onToggleProtect($event.uid, $event.safe)"
              (stripCards)="onStripCardsFromGear($event)"
              (openSocketCards)="openSocketPanel($event)"
              (bulkAction)="onBulkAction($event)"
              (sellItem)="onSellItem($event)"
              (discardItem)="onDiscardItem($event)"
              (converted)="stateChanged.emit($event)"
              (readGear)="onReadGear($event)"
            />
          }
          @case ('cards') {
            <ro-cards-tab
              [character]="character()"
              [stash]="stash()"
              [socketPanel]="socketGear() ? socketPanel : null"
              (openSocketForGear)="openSocketPanel($event)"
            />
          }
          @case ('pets') {
            <ro-npc-shortcut class="cp-pet-shortcut" npcId="petkeeper" [availableNpcIds]="availableNpcIds()"
              (serviceRequested)="npcServiceRequested.emit($event)" />
            <ng-content select="[characterPanelPetsTab]">
              <ro-pet-roster [collection]="effectivePets()" [carried]="character().pet" (carry)="onCarryPet($event)" />
            </ng-content>
          }
          @case ('cos') {
            <ng-content select="[characterPanelCosmeticsTab]">
              <ro-cosmetic-wardrobe [character]="character()" [inventory]="stash().inventory"
                [collection]="effectiveCosmetics()" [kills]="cosmeticKills()" (wear)="onWearCosmetics($event)" />
            </ng-content>
          }
          @case ('stats') {
            <ro-stats-tab
              [character]="character()"
              [stash]="stash()"
              (adjustStat)="onAdjustStat($event.stat, $event.delta)"
              (resetStats)="onResetStats()"
            />
          }
          @case ('talents') {
            <ro-talents-tab
              [character]="character()"
              [stash]="stash()"
              (saveLoadout)="saveLoadout($event)"
              (applyLoadout)="changeLoadout($event, 'apply')"
              (deleteLoadout)="changeLoadout($event, 'delete')"
              (allocateTalent)="onAllocateTalent($event)"
              (deallocateTalent)="onDeallocateTalent($event)"
              (resetTalents)="onResetTalents($event)"
              [initialJob]="initialTalentJob()"
              [canBrowseJob]="canBrowseJob()"
              (browseJob)="browseJob.emit($event)"
              [availableNpcIds]="availableNpcIds()"
              (npcServiceRequested)="npcServiceRequested.emit($event)"
            />
          }
        }
      </div>

      <ng-template #socketPanel>
        @if (socketGear(); as gear) {
          <ro-card-socket-panel
            [inventoryView]="inventory"
            [albumView]="album"
            [gear]="gear"
            [stock]="stash().cards"
            [job]="character().job"
            (inserted)="onSocketCard(gear.uid, $event.slotIndex, $event.cardId)"
            (removed)="onUnsocketCard(gear.uid, $event)"
            (closed)="closeSocketPanel()"
          />
        }
      </ng-template>

      @if (!talents) { <div roWindowFooter class="btn-row pad cp-foot">
        @if (expeditionTab(); as tab) {
          @if (expeditionDraft()) {
            <span class="cp-pending" role="status">
              {{ 'character.expedition.pending' | translate: {
                core: (tab.coreName() | translate), count: tab.plan().banished.length
              } }}
            </span>
          }
          <div class="cp-actions">
            <button type="button" roButton (click)="expeditionDraft.set(undefined)">{{ 'global.cancel' | translate }}</button>
            <button type="button" roButton variant="primary" (click)="tab.save()">{{ 'character.expedition.apply' | translate }}</button>
          </div>
        }
        <button type="button" roButton class="cp-close" (click)="closed.emit()">{{ 'global.close' | translate }}</button>
      </div> }
    </ro-window>

    @if (presetsOpen()) {
      <ro-loadout-presets-dialog
        [character]="character()"
        [stash]="stash()"
        [wornCosmetics]="effectiveWorn()"
        [applyContext]="presetContext()"
        (applied)="onPresetApplied($event)"
        (closed)="presetsOpen.set(false)"
      />
    }
    <ro-overlay-host class="panel-overlays" />
  `,
  styleUrl: './character-panel.component.css',
})
export class CharacterPanelComponent {
  private readonly overlay = inject(OverlayService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly assets = inject(AssetManifestService);
  private readonly characters = inject(CharacterRepository);
  private readonly i18n = inject(TranslateService);

  /** 廣場場景尚未就緒時也能開啟面板，語系服務會合併重複請求。 */
  constructor() {
    void this.i18n.preloadDomains(['character', 'job', 'talent', 'equipment', 'attribute', 'skill', 'npc', 'card']);
  }

  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly roomTrial = inject(ROOM_TRIAL_TOWN);

  readonly character = input.required<Character>();
  readonly stash = input.required<AccountStash>();
  readonly wornCosmetics = input<WornCosmetics>();
  readonly cosmeticsCollection = input<CosmeticCollection>();
  readonly petCollection = input<PetCollection>();
  readonly otherCharacters = input<
    readonly {
      readonly id: string;
      readonly name: string;
      readonly equipped: Readonly<Record<string, string>>;
    }[]
  >([]);
  readonly ownedPets = input<ReadonlySet<string> | undefined>(undefined);
  readonly effectivePets = computed(() => this.petCollection() ?? parsePetCollection(this.readProgress(PET_STORAGE_KEY)));
  readonly effectiveOwnedPets = computed(() => this.ownedPets() ?? new Set(Object.keys(this.effectivePets().pets)));
  readonly effectiveCosmetics = computed(() => {
    const collection = this.cosmeticsCollection() ?? parseCosmeticCollection(this.readProgress(COSMETICS_STORAGE_KEY));
    const override = this.wornCosmetics();
    return override ? { ...collection, worn: { ...collection.worn, [this.character().id]: override } } : collection;
  });
  readonly effectiveWorn = computed(() => this.wornCosmetics() ?? getWornCosmetics(this.effectiveCosmetics(), this.character().id));
  readonly cosmeticKills = computed(() => {
    const progress = this.readProgress(ACHIEVEMENT_STORAGE_KEY) as Partial<AchievementProgress> | undefined;
    return progress?.kills ?? {};
  });
  readonly activeTab = model<CharacterPanelTab>('equip');
  readonly initialTalentJob = input<JobId>();
  readonly canBrowseJob = input(false);
  readonly browseJob = output<JobId>();
  readonly availableNpcIds = input<ReadonlySet<string>>();
  readonly npcServiceRequested = output<NpcShortcutRequest>();

  private readonly talentJob = computed(() => this.character().promotion ?? this.character().job);

  readonly stateChanged = output<CharacterPanelChangeEvent>();
  readonly backRequested = output<void>();
  readonly closed = output<void>();

  private readonly socketTargetUid = signal<string | null>(null);
  protected readonly socketGear = computed(() => {
    const uid = this.socketTargetUid();
    return uid ? this.stash().inventory.find((gear) => gear.uid === uid) : undefined;
  });
  private readonly ownerId = computed(() => this.character().id);
  readonly expeditionDraft = linkedSignal({
    source: this.ownerId, computation: (): ExpeditionSelection | undefined => undefined,
  });
  readonly banishUnlocked = computed(() => expeditionBanishAccess(normalizeAchievements(
    this.readProgress(ACHIEVEMENT_STORAGE_KEY) as Partial<AchievementProgress> | undefined,
  )).unlocked);
  readonly presetsOpen = signal<boolean>(false);
  readonly presetContext = computed<ApplyPresetContext>(() => ({
    banishUnlocked: this.banishUnlocked(),
    otherCharacters: this.otherCharacters(),
    ownedPets: this.effectiveOwnedPets(),
    isValidClothDye: (cloth) => this.canUsePresetDye(cloth),
  }));

  protected readonly expeditionTab = viewChild(ExpeditionTabComponent);
  readonly panelTitle = computed(() => {
    const hero = this.character();
    if (this.roomTrial) {
      const level = this.i18n.t('character.select.baseLevel', { n: hero.level });
      return [hero.name, this.jobDisplayName(hero), level].join(' · ');
    }
    return this.i18n.t('character.panel.identity', {
      name: hero.name, job: this.jobDisplayName(hero), level: hero.level, jobLevel: hero.jobLevel,
    });
  });

  readonly statPointsLeft = computed(() =>
    remainingStatPoints(this.character().level, this.character().stats),
  );

  readonly talentPointsLeft = computed(() => this.roomTrial ? 0 :
    getRemainingTalentPoints(
      this.talentJob(),
      this.character().jobLevel,
      this.character().talents,
    ),
  );

  readonly totalGearScore = computed(() =>
    computeCharacterGearScore(this.character(), this.stash()),
  );

  readonly hasNewEquip = computed(() =>
    hasNewEquipmentForCharacter(this.character(), this.stash()),
  );

  /** 優先關閉配裝視窗或插卡面板，再由外層對話框處理角色視窗的 Escape。原生確認視窗自行處理 Escape。 */
  onNestedEscape(event: Event): void {
    if (event.defaultPrevented || this.overlay.activeDialog()) return;
    if (event instanceof KeyboardEvent && event.repeat) return;
    if (event.target instanceof Element && event.target.closest('.conversion-dialog[open], .socket-confirmation[open], .bulk-dialog[open]')) return;
    if (this.presetsOpen()) {
      event.preventDefault();
      this.presetsOpen.set(false);
      return;
    }
    if (this.socketTargetUid()) {
      event.preventDefault();
      this.closeSocketPanel();
    }
  }

  /** 僅切換目前模式支援的分頁，並結束進行中的插卡操作。 */
  onTabChange(tabId: CharacterPanelTab): void {
    if (this.roomTrial && (tabId === 'talents' || tabId === 'expedition')) return;
    if (tabId !== this.activeTab()) this.resetSocketPanel();
    this.activeTab.set(tabId);
  }

  /** 標記裝備已閱。背包選取新裝備時回到一般詳情。 */
  onReadGear(uid: string): void {
    if (this.activeTab() === 'inv' && uid !== this.socketTargetUid()) this.resetSocketPanel();
    const character = this.character();
    const stash = markEquipmentRead(this.stash(), uid, character.id);
    if (stash !== this.stash()) this.stateChanged.emit({ character, stash });
  }

  /** 從目前分頁開啟插卡。新制裝備與舊制裝備都在面板內處理，不跳往鐵匠。 */
  protected openSocketPanel(uid: string): void {
    const gear = this.stash().inventory.find((item) => item.uid === uid);
    if (!gear) return;
    this.socketTargetUid.set(uid);
  }

  /** 切換頁籤或裝備欄位時，清除原先開啟的鑲嵌面板。 */
  protected resetSocketPanel(): void {
    this.socketTargetUid.set(null);
  }

  /** 回到一般詳情，並將焦點交還給該裝備的原操作入口。 */
  protected closeSocketPanel(): void {
    const uid = this.socketTargetUid();
    const attr = 'data-open-card-socket';
    this.resetSocketPanel();
    afterNextRender(() => {
      const openers = this.host.nativeElement.querySelectorAll<HTMLButtonElement>(`[${attr}]`);
      Array.from(openers).find((button) => button.getAttribute(attr) === uid)?.focus();
    }, { injector: this.injector });
  }

  /** 裝備頁與背包共用換裝。只在有可移轉的卡片時詢問，取消不改變裝備或卡片。 */
  async onEquipToSlot(uid: string, slotId: EquipmentSlotId): Promise<void> {
    const before = this.character();
    const fromUid = before.equipped[slotId];
    const stash = this.stash();
    const from = stash.inventory.find((gear) => gear.uid === fromUid);
    const to = stash.inventory.find((gear) => gear.uid === uid);
    if (!to || Object.values(before.equipped).includes(uid) ||
        !equipGearItem(before, stash, uid, slotId, this.otherCharacters()).ok) return;
    const oldCount = from?.cards.filter(Boolean).length ?? 0;
    const moved = from && oldCount ? moveEquippedCards(stash, from.uid, uid) : stash;
    const remaining = moved === stash ? oldCount : moved.inventory.find(item => item.uid === fromUid)!.cards.filter(Boolean).length;
    const openSlots = oldCount - remaining;
    let moveCards = false;
    if (from && to && from !== to && oldCount && openSlots) {
      const oldName = getEquipmentById(from.itemId) ? this.i18n.t(equipmentNameKey(from.itemId)) : String(from.itemId);
      const newName = getEquipmentById(to.itemId) ? this.i18n.t(equipmentNameKey(to.itemId)) : String(to.itemId);
      const oldText = this.i18n.translate(oldCount === 1 ? 'character.panel.socketedOne' : 'character.panel.socketedMany', { old: oldName, n: oldCount });
      const moveText = this.i18n.translate(openSlots >= oldCount ? 'character.panel.transferAll' : 'character.panel.transferSome', { new: newName, n: openSlots });
      const choice = await this.overlay.openDialog({
        title: this.i18n.translate('character.panel.changeGear'), message: `${oldText} ${moveText}`,
        actions: [
          { id: 'keep', label: this.i18n.translate('character.panel.leaveThem') },
          { id: 'move', label: this.i18n.translate('character.panel.moveCards'), primary: true },
          { id: 'cancel', label: this.i18n.translate('global.cancel') },
        ],
      });
      if (choice !== 'keep' && choice !== 'move') return;
      moveCards = choice === 'move';
    }
    const character = this.character();
    const currentStash = this.stash();
    // 確認期間如果換了角色、裝備或卡片，不能套用舊的移轉結果。
    if (character.id !== before.id || character.equipped[slotId] !== fromUid ||
        currentStash !== stash || Object.values(character.equipped).includes(uid)) return;
    const res = equipGearItem(character, currentStash, uid, slotId, this.otherCharacters());
    if (!res.ok) return;
    const next = moveCards ? moved : currentStash;
    this.stateChanged.emit({ character: res.character, stash: markEquipmentRead(next, uid, character.id) });
  }

  /** 依裝備 UID 從目前角色的實際欄位卸下。 */
  protected onUnequipItem(uid: string): void {
    const equipped = this.character().equipped;
    const slotId = Object.values(EquipmentSlotId).find((slot) => equipped[slot] === uid);
    if (slotId) this.onUnequipSlot(slotId);
  }

  onUnequipSlot(slotId: EquipmentSlotId): void {
    const next = unequipGearSlot(this.character(), slotId);
    if (next !== this.character()) {
      this.stateChanged.emit({ character: next, stash: this.stash() });
    }
  }

  onStripAll(): void {
    const next = stripAllEquippedGear(this.character());
    if (next !== this.character()) {
      this.stateChanged.emit({ character: next, stash: this.stash() });
    }
  }

  /** 僅移除確認時的單件裝備卡片。等待期間若換角、換裝或卡槽異動，取消此次操作。 */
  protected async confirmStripGearCards(uid: string): Promise<void> {
    const characterId = this.character().id;
    const gear = this.stash().inventory.find(item => item.uid === uid);
    if (!gear || gear.forge !== undefined) return;
    const count = gear.cards.filter(Boolean).length;
    if (!count || !(await this.confirm('card.socket.remove', 'card.socket.remove',
      'equipment.panel.removeGearCards', { count }))) return;
    const character = this.character();
    if (character.id !== characterId || !Object.values(character.equipped).includes(uid) ||
        this.stash().inventory.find(item => item.uid === uid) !== gear) return;
    this.onStripCardsFromGear(uid);
  }

  async onStripEquippedCards(count: number): Promise<void> {
    const characterId = this.character().id;
    const message = count === 1
      ? 'card.socket.removeEquippedOne'
      : 'card.socket.removeEquippedMany';
    if (!(await this.confirm('card.socket.removeAll', 'card.socket.remove', message, { n: count }))) return;
    const character = this.character();
    if (character.id !== characterId) return;
    const stash = stripEquippedCards(character, this.stash());
    if (stash !== this.stash()) this.stateChanged.emit({ character, stash });
  }

  onToggleProtect(uid: string, safe: boolean): void {
    const nextStash = setItemProtection(this.stash(), uid, safe);
    if (nextStash !== this.stash()) {
      this.stateChanged.emit({ character: this.character(), stash: nextStash });
    }
  }

  onStripCardsFromGear(uid: string): void {
    const gear = this.stash().inventory.find((g) => g.uid === uid);
    if (!gear || gear.forge !== undefined) return;
    const stripped = stripAllCards(gear.cards, this.stash().cards);
    if (stripped.removedCount === 0) return;
    const nextStash: AccountStash = {
      ...this.stash(),
      cards: stripped.stock,
      inventory: this.stash().inventory.map((g) =>
        g.uid === uid ? { ...g, cards: stripped.slots } : g,
      ),
    };
    this.stateChanged.emit({ character: this.character(), stash: nextStash });
  }

  /** 使用最新角色與倉庫逐件驗證，只在整批成功後寫入一次。 */
  onBulkAction(event: { mode: 'sell' | 'discard'; items: readonly GearInstance[] }): void {
    let character = this.character();
    let stash = this.stash();
    const refs = [character, ...this.otherCharacters()];
    if (!event.items.length) return;
    for (const item of event.items) {
      if (stash.inventory.find(gear => gear.uid === item.uid) !== item ||
        !checkGearDiscard(stash, item.uid, character, refs).canDiscard || readForgeState(item)?.pending) return;
      if (event.mode === 'sell') {
        const result = sellGearItem(character, stash, item.uid, refs);
        if (!result.ok) return;
        character = result.character;
        stash = result.stash;
      } else {
        const result = discardGear(stash, item.uid, character, refs);
        if (!result.ok) return;
        stash = result.stash;
      }
    }
    this.stateChanged.emit({ character, stash });
  }

  /** 丟棄裝備：卡片退回卡片冊、裝備消失，立刻寫入存檔（使用者 2026-12-08）。 */
  onDiscardItem(uid: string): void {
    const refs: EquipmentReference[] = [
      { id: this.character().id, equipped: this.character().equipped },
      ...this.otherCharacters().map((c) => ({ id: c.id, equipped: c.equipped })),
    ];
    const res = discardGear(this.stash(), uid, { id: this.character().id, equipped: this.character().equipped }, refs);
    if (res.ok) {
      this.stateChanged.emit({ character: { ...this.character(), equipped: res.character.equipped }, stash: res.stash });
    }
  }

  onSellItem(uid: string): void {
    const refs: EquipmentReference[] = [
      { id: this.character().id, equipped: this.character().equipped },
      ...this.otherCharacters().map((c) => ({ id: c.id, equipped: c.equipped })),
    ];
    const res = sellGearItem(this.character(), this.stash(), uid, refs);
    if (res.ok) {
      this.stateChanged.emit({ character: res.character, stash: res.stash });
    }
  }

  /** 依面板顯示的卡槽處理一般裝備，庫存和卡槽使用同一次更新。 */
  onSocketCard(gearUid: string, slotIndex: number, cardId: number): void {
    const gear = this.stash().inventory.find((g) => g.uid === gearUid);
    if (!gear || gear.forge !== undefined) return;
    const def = getEquipmentById(gear.itemId);
    if (!def) return;
    const res = socketCard(gearCardSlots(gear), this.stash().cards, slotIndex, cardId, def.slot);
    if (!res.changed) return;
    const nextStash: AccountStash = {
      ...this.stash(),
      cards: res.stock,
      inventory: this.stash().inventory.map((g) =>
        g.uid === gearUid ? { ...g, cards: res.slots } : g,
      ),
    };
    this.stateChanged.emit({ character: this.character(), stash: nextStash });
  }

  onUnsocketCard(gearUid: string, slotIndex: number): void {
    const gear = this.stash().inventory.find((g) => g.uid === gearUid);
    if (!gear || gear.forge !== undefined) return;
    const res = unsocketCard(gear.cards, this.stash().cards, slotIndex);
    if (!res.changed) return;
    const nextStash: AccountStash = {
      ...this.stash(),
      cards: res.stock,
      inventory: this.stash().inventory.map((g) =>
        g.uid === gearUid ? { ...g, cards: res.slots } : g,
      ),
    };
    this.stateChanged.emit({ character: this.character(), stash: nextStash });
  }

  onAdjustStat(stat: PrimaryStat, delta: number): void {
    const char = this.character();
    const nextStats = { ...char.stats };
    const steps = Math.abs(delta);
    let changed = false;

    if (delta > 0) {
      for (let i = 0; i < steps; i++) {
        if (!canRaiseStat(char.level, nextStats, stat)) break;
        nextStats[stat] += 1;
        changed = true;
      }
    } else {
      for (let i = 0; i < steps; i++) {
        if (nextStats[stat] <= STAT_MINIMUM) break;
        nextStats[stat] -= 1;
        changed = true;
      }
    }

    if (changed) {
      this.stateChanged.emit({
        character: { ...char, stats: nextStats },
        stash: this.stash(),
      });
    }
  }

  onResetStats(): void {
    const char = this.character();
    this.stateChanged.emit({
      character: { ...char, stats: initialStats() },
      stash: this.stash(),
    });
  }

  /** 保存目前配點，不變更出征選擇。 */
  saveLoadout(name: string): void {
    this.stateChanged.emit({ character: saveTalentLoadout(this.character(), name), stash: this.stash() });
  }

  /** 確認後再檢查角色與配點，避免跨角色套用舊資料。 */
  async changeLoadout(name: string, action: 'apply' | 'delete'): Promise<void> {
    const hero = this.character();
    const item = hero.talentLoadouts?.find(entry => entry.name === name);
    if (!item || (action === 'apply' && !validTalentLoadout(hero, item))) return;
    const key = 'character.talentLoadout.';
    if (!(await this.confirm(key + 'title', key + action,
      key + (action === 'apply' ? 'confirmApplyNamed' : 'confirmDeleteNamed'), { name })) || this.character() !== hero) return;
    const character = action === 'apply' ? { ...hero, talents: { ...item.talents } } : deleteTalentLoadout(hero, name);
    const draft = this.expeditionDraft();
    if (action === 'delete' && draft?.talentLoadout === name) {
      this.expeditionDraft.set({ core: draft.core, banished: draft.banished });
    }
    this.stateChanged.emit({ character, stash: this.stash() });
  }

  /** 以目前角色的職業、路線及符文資格解鎖天賦卡。 */
  onAllocateTalent(talentId: string): void {
    const char = this.character();
    const job = this.talentJob();
    const res = allocateTalent(talentId, job, char.jobLevel, char.talents, char.spec, char);
    if (!res.changed) return;
    this.stateChanged.emit({
      character: { ...char, talents: res.talents },
      stash: this.stash(),
    });
  }

  onDeallocateTalent(talentId: string): void {
    const char = this.character();
    const res = deallocateTalent(talentId, char.talents);
    if (!res.changed) return;
    this.stateChanged.emit({
      character: { ...char, talents: res.talents },
      stash: this.stash(),
    });
  }

  /** 確認後免費清除指定職業配點，切換角色時捨棄操作。 */
  async onResetTalents(jobId: JobId): Promise<void> {
    const before = this.character();
    const job = this.talentJob();
    if (!getJobLineage(job).includes(jobId)) return;
    const points = getTotalSpentPoints(before.talents, jobId);
    if (points === 0) return;
    const target = getJob(jobId);
    const advanced = jobId === job && activeAdvancement(before);
    const name = advanced ? advancedJobNameKey(advanced) :
      (before.look.gender === 'f' ? target?.femaleNameKey : undefined) ?? target?.nameKey ?? jobId;
    const args = {
      job: this.i18n.t(name),
      points,
      before: getRemainingTalentPoints(job, before.jobLevel, before.talents, jobId, before),
      after: getTalentPointsBudget(job, before.jobLevel, jobId, before),
    };
    if (!(await this.confirm('talent.panel.resetJob', 'talent.panel.resetJob', 'talent.panel.confirmResetJob',
      args, { job: args.job }))) return;
    const char = this.character();
    if (char.id !== before.id || this.talentJob() !== job) return;
    if (getTotalSpentPoints(char.talents, jobId) !== points ||
      getTalentPointsBudget(job, char.jobLevel, jobId, char) !== args.after) return;
    const nextTalents = resetJobTalents(char.talents, jobId);
    this.stateChanged.emit({
      character: { ...char, talents: nextTalents },
      stash: this.stash(),
    });
  }

  onCarryPet(id: string | undefined): void {
    if (id && !canEquipPet(this.effectivePets(), id)) return;
    const character = this.character();
    if (character.pet === id) return;
    this.stateChanged.emit({ character: { ...character, pet: id }, stash: this.stash() });
  }

  onWearCosmetics(collection: CosmeticCollection): void {
    this.stateChanged.emit({ character: this.character(), stash: this.stash(),
      wornCosmetics: getWornCosmetics(collection, this.character().id) });
  }

  private readProgress(key: typeof PET_STORAGE_KEY | typeof COSMETICS_STORAGE_KEY | typeof ACHIEVEMENT_STORAGE_KEY): unknown {
    progressRevision();
    try {
      return readProgressValue(this.storage, key);
    } catch {
      return undefined;
    }
  }

  /** 只有明確套用時才將草稿交由角色儲存流程持久化。 */
  applyExpedition(expedition: ExpeditionSelection): void {
    this.expeditionDraft.set(undefined);
    this.stateChanged.emit({ character: { ...this.character(), expedition }, stash: this.stash() });
  }

  /** 套用預設時捨棄先前草稿，避免覆蓋預設的有效配置。 */
  onPresetApplied(result: ApplyPresetResult): void {
    this.expeditionDraft.set(undefined);
    this.stateChanged.emit({
      character: result.character,
      stash: result.stash,
      wornCosmetics: result.wornCosmetics,
    });
  }

  /** 依職業與角色性別取得顯示名稱。 */
  private jobDisplayName(character: Character): string {
    const advanced = activeAdvancement(character);
    if (advanced) return this.i18n.t(advancedJobNameKey(advanced));
    const job = getJob(character.promotion ?? character.job);
    const field = character.look.gender === 'f' && job?.femaleNameKey ? 'femaleName' : 'name';
    return job ? this.i18n.t(jobTranslationKey(job, field)) : character.job;
  }

  /** 依帳號已取得的染色與歷史通關紀錄驗證配裝方案。 */
  private canUsePresetDye(cloth: number): boolean {
    const manifest = this.assets.manifest();
    if (!manifest) return false;
    const character = this.character();
    const achievement = this.readProgress(ACHIEVEMENT_STORAGE_KEY) as Partial<AchievementProgress> | undefined;
    const roster = this.characters.read();
    const dyes = progressionDyes(achievement?.dyes, roster);
    return isStylistLookAllowed(manifest, character, { ...character.look, cloth }, dyes, bestClearedTowerFloor(roster));
  }

  /** 開啟目前角色視窗的確認對話框，取消或關閉皆回傳 false。 */
  private async confirm(
    title: string,
    action: string,
    message: string,
    args?: Readonly<Record<string, string | number>>,
    actionArgs?: Readonly<Record<string, string | number>>,
  ): Promise<boolean> {
    const answer = await this.overlay.openDialog({
      title: this.i18n.translate(title, actionArgs),
      message: this.i18n.translate(message, args).replaceAll(/<\/?b>/g, ''),
      actions: [
        { id: 'confirm', label: this.i18n.translate(action, actionArgs), primary: true },
        { id: 'cancel', label: this.i18n.translate('global.cancel') },
      ],
    });
    return answer === 'confirm';
  }
}
