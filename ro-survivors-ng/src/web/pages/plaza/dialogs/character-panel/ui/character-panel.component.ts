import { ExpeditionTabComponent } from './expedition-tab.component';
import { activeAdvancement, advancedJobNameKey, secondarySpecialization } from '@game/characters';
/**
 * 角色綜合面板主元件（web/pages/plaza/dialogs/character-panel，對齊原作 #charpanel）。
 * 提供 Base/Job 進度、Gearscore、八個分頁、配裝方案與 ESC 關閉。
 */

import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  ViewEncapsulation,
  computed,
  inject,
  input,
  linkedSignal,
  model,
  output,
  signal,
} from '@angular/core';
import {
  expeditionBanishAccess, normalizeAchievements, discardGear, setItemProtection, type AccountStash, type EquipmentReference, COSMETICS_STORAGE_KEY,
  parseCosmeticCollection, wornCosmetics as getWornCosmetics, type CosmeticCollection,
  type WornCosmetics, ACHIEVEMENT_STORAGE_KEY, progressionDyes, type AchievementProgress, canEquipPet,
  parsePetCollection, PET_STORAGE_KEY, type PetCollection,
} from '@game/inventory';
import { socketCard, stripAllCards, unsocketCard, EquipmentSlotId } from '@game/items';
import {
  STAT_MINIMUM, baseExperienceToNext, canRaiseStat, initialStats, jobExperienceToNext,
  remainingStatPoints, type Character, type PrimaryStat,
} from '@game/characters';
import { CharacterRepository } from '@web/adapters/character';
import { bestClearedTowerFloor } from '@game/stages';
import { progressRevision, readProgressValue } from '@web/adapters/save-game';
import { equipmentNameKey } from '@web/ui/item';
import {
  type ExpeditionSelection, getEquipmentById, type ApplyPresetContext, type ApplyPresetResult, computeCharacterGearScore,
  equipGearItem, hasNewEquipmentForCharacter, markEquipmentRead, moveEquippedCards, sellGearItem,
  stripAllEquippedGear, stripEquippedCards, unequipGearSlot, canManageGearSockets,
} from '@game/equipment';
import { getJob, jobTranslationKey, type JobId } from '@game/jobs';
import {
  equippedRuneKeys, SPEC_RESET_KAFRA_COST, TALENT_JOB_META, allocateTalent, deallocateTalent, getJobBranches,
  talentBranchKey, getJobLineage, getRemainingTalentPoints, getTalentById, resetJobTalents,
  resetSpecialization, type RuneBoardState,
} from '@game/skills';
import { LoadoutPresetsDialogComponent } from '@web/ui/loadout-presets';
import { isStylistLookAllowed } from '@web/adapters/manage-cosmetics';
import { CosmeticWardrobeComponent } from '@web/ui/manage-cosmetics';
import { PetRosterComponent } from '@web/ui/manage-pets';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { AssetManifestService } from '@web/adapters/assets';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import {
  RoButtonDirective, OverlayHostComponent, OverlayService, RoTabsComponent, RoWindowComponent,
  type RoTabItem,
} from '@web/ui/controls';
import type { CharacterPanelChangeEvent, CharacterPanelTab } from '../model/character-panel.types';
import { gearCardSlots } from '../model/card-panel-details';
import { CardSocketPanelComponent } from './card-socket-panel.component';
import { CardsTabComponent } from './cards-tab.component';
import { EquipTabComponent } from './equip-tab.component';
import { InvTabComponent } from './inv-tab.component';
import { StatsTabComponent } from './stats-tab.component';
import { TalentsTabComponent } from './talents-tab.component';
import { RuneBoardTabComponent } from './rune-board-tab.component';

/** 管理廣場角色視窗的分頁、配裝操作與進度更新。 */
@Component({
  selector: 'ro-character-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  providers: [OverlayService],
  imports: [
    OverlayHostComponent,
    RoWindowComponent,
    RoTabsComponent,
    RoButtonDirective,
    TranslatePipe,
    EquipTabComponent,
    InvTabComponent,
    CardsTabComponent,
    CardSocketPanelComponent,
    StatsTabComponent,
    TalentsTabComponent,
    RuneBoardTabComponent,
    ExpeditionTabComponent,
    LoadoutPresetsDialogComponent,
    CosmeticWardrobeComponent,
    PetRosterComponent,
  ],
  host: {
    '(keydown.escape)': 'onNestedEscape($event)',
  },
  template: `
    <ro-window
      class="panel-window"
      [class.cp-fixed-actions]="activeTab() === 'stats' || activeTab() === 'talents'"
      [windowTitle]="panelTitle()"
      [closable]="false"
      [closeLabel]="'global.close' | translate"
      (closed)="closed.emit()"
    >
      <div class="cp-header">
        <b class="cp-lv">Base Lv {{ character().level }}</b>
        <div class="bar exp cp-exp">
          <div [style.width.%]="baseExpPct()"></div>
        </div>
        <div class="muted exp-text">{{ baseExpText() }}</div>
        <div class="cp-points">
          @if (statPointsLeft() > 0) {
            <button type="button" class="points-pill" data-points="stats" (click)="onTabChange('stats')">
              {{ 'character.stats.pointsLeft' | translate }} {{ statPointsLeft() }}
            </button>
          }
        </div>

        <b class="cp-lv">Job Lv {{ character().jobLevel }}</b>
        <div class="bar exp job cp-exp">
          <div [style.width.%]="jobExpPct()"></div>
        </div>
        <div class="muted exp-text">{{ jobExpText() }}</div>
        <div class="cp-points">
          @if (talentPointsLeft() > 0) {
            <button type="button" class="points-pill" data-points="talents" (click)="onTabChange('talents')">
              {{ talentPointsText() }}
            </button>
          }
        </div>
      </div>

      <div class="cp-tabrow">
        <ro-tabs
          [tabs]="tabItems()"
          [activeId]="activeTab()"
          (activeIdChange)="onTabChange($event)"
        />
        <div class="gs-total">
          <span>{{ 'character.panel.gearscore' | translate }}</span>
          <b>{{ totalGearScore() }}</b>
        </div>
      </div>

      <div class="cp-tab-body">
        @switch (activeTab()) {
          @case ('expedition') {
            <ro-expedition-tab [character]="character()" [stash]="stash()" [remaining]="talentPointsLeft()"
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
              (readGear)="onReadGear($event)"
              (openSocketCards)="openSocketPanel($event)"
              (openGearSockets)="openGearSocketPanel($event)"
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
              (openGearSockets)="openGearSocketPanel($event)"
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
          @case ('runes') {
            <ro-rune-board-tab [character]="character()" (boardChange)="onRuneBoardChange($event)" />
          }
          @case ('talents') {
            <ro-talents-tab
              [character]="character()"
              [stash]="stash()"
              (allocateTalent)="onAllocateTalent($event)"
              (deallocateTalent)="onDeallocateTalent($event)"
              (resetTalents)="onResetTalents($event)"
              (resetSpec)="onResetSpec()"
              (chooseSpec)="onChooseSpec($event)"
            />
          }
        }
      </div>

      <ng-template #socketPanel>
        @if (socketGear(); as gear) {
            <ro-card-socket-panel
              [gear]="gear"
              [stock]="stash().cards"
              [job]="character().job"
              (inserted)="onSocketCard(gear.uid, $event.slotIndex, $event.cardId)"
              (removed)="onUnsocketCard(gear.uid, $event)"
              (closed)="closeSocketPanel()"
            />
        }
      </ng-template>

      <div roWindowFooter class="btn-row pad cp-foot">
        <button type="button" roButton (click)="closed.emit()">
          {{ 'character.panel.backToProntera' | translate }}
        </button>
      </div>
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
  private readonly talentJob = computed(() => this.character().promotion ?? this.character().job);

  readonly smithRequested = output<string>();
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

  readonly panelTitle = computed(
    () => `${this.character().name} · ${this.jobDisplayName(this.character())}`,
  );

  readonly baseExpNeeded = computed(() => Math.max(1, baseExperienceToNext(this.character().level)));
  readonly jobExpNeeded = computed(() => Math.max(1, jobExperienceToNext(this.character().jobLevel, this.character())));
  readonly baseExpText = computed(() => `${this.character().exp} / ${this.baseExpNeeded()} EXP`);
  readonly jobExpText = computed(() => `${this.character().jobExp} / ${this.jobExpNeeded()} EXP`);
  readonly baseExpPct = computed(() =>
    Math.min(100, Math.round((this.character().exp / this.baseExpNeeded()) * 100)),
  );
  readonly jobExpPct = computed(() =>
    Math.min(100, Math.round((this.character().jobExp / this.jobExpNeeded()) * 100)),
  );

  readonly statPointsLeft = computed(() =>
    remainingStatPoints(this.character().level, this.character().stats),
  );

  readonly talentPointsLeft = computed(() =>
    getRemainingTalentPoints(
      this.talentJob(),
      this.character().jobLevel,
      this.character().talents,
    ),
  );

  readonly talentPointsText = computed(() => {
    const n = this.talentPointsLeft();
    const key = n === 1 ? 'talent.panel.point' : 'talent.panel.points';
    return this.i18n.translate(key, { n });
  });

  readonly totalGearScore = computed(() =>
    computeCharacterGearScore(this.character(), this.stash()),
  );

  readonly hasNewEquip = computed(() =>
    hasNewEquipmentForCharacter(this.character(), this.stash()),
  );

  readonly tabItems = computed<readonly RoTabItem[]>(() => {
    const hasNew = this.hasNewEquip();
    return [
      { id: 'equip', label: this.i18n.translate('character.tabs.equipment'), hasNew },
      { id: 'inv', label: this.i18n.translate('character.tabs.inventory'), hasNew },
      { id: 'cards', label: this.i18n.translate('character.tabs.cards') },
      { id: 'pets', label: this.i18n.translate('character.tabs.pets') },
      { id: 'cos', label: this.i18n.translate('character.tabs.cosmetics') },
      { id: 'stats', label: this.i18n.translate('character.tabs.status') },
      ...(this.character().runeBoard ? [] : [{ id: 'talents', label: this.i18n.translate('character.tabs.job') }]),
      { id: 'expedition', label: this.i18n.translate('character.tabs.expedition') },
      { id: 'runes', label: this.i18n.translate('character.tabs.runes') },
    ];
  });

  /** 優先關閉配裝視窗或插卡面板，再由外層對話框處理角色視窗的 Escape。原生確認視窗自行處理 Escape。 */
  onNestedEscape(event: Event): void {
    if (event.defaultPrevented || this.overlay.activeDialog()) return;
    if (event instanceof KeyboardEvent && event.repeat) return;
    if (event.target instanceof Element && event.target.closest('.conversion-dialog[open], .socket-confirmation[open]')) return;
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

  /** 切換分頁時結束目前分頁的插卡操作。 */
  onTabChange(tabId: string): void {
    if (tabId !== this.activeTab()) this.resetSocketPanel();
    this.activeTab.set(tabId as CharacterPanelTab);
  }

  /** 標記裝備已閱。背包選取新裝備時回到一般詳情。 */
  onReadGear(uid: string): void {
    if (this.activeTab() === 'inv' && uid !== this.socketTargetUid()) this.resetSocketPanel();
    const character = this.character();
    const stash = markEquipmentRead(this.stash(), uid, character.id);
    if (stash !== this.stash()) this.stateChanged.emit({ character, stash });
  }

  /** 從目前分頁開啟插卡。新制裝備使用完整的鑲嵌面板。 */
  protected openSocketPanel(uid: string): void {
    const gear = this.stash().inventory.find((item) => item.uid === uid);
    if (!gear) return;
    if (gear.forge !== undefined) {
      this.openGearSocketPanel(uid);
      return;
    }
    this.socketTargetUid.set(uid);
  }

  /** 只允許編輯目前角色可調整的已開孔裝備。 */
  protected openGearSocketPanel(uid: string): void {
    const gear = this.stash().inventory.find((item) => item.uid === uid);
    if (!gear || !canManageGearSockets(gear, this.character().id, this.otherCharacters())) return;
    this.smithRequested.emit(uid);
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

  /** 依目前兩個專精驗證配點，保留既有第一專精。 */
  onAllocateTalent(talentId: string): void {
    const char = this.character();
    const job = this.talentJob();
    const node = getTalentById(talentId);
    if (node?.job === job && (TALENT_JOB_META[job]?.rank ?? 1) >= 2 && char.spec === undefined) return;
    const res = allocateTalent(talentId, job, char.jobLevel, char.talents, char.spec, char,
      node ? undefined : equippedRuneKeys(char, this.stash().inventory));
    if (!res.changed) return;
    this.stateChanged.emit({
      character: { ...char, talents: res.talents, spec: res.spec },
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

  /** 確認期間若角色或專精已變動，捨棄舊操作。 */
  async onChooseSpec(branchIndex: number): Promise<void> {
    const current = this.character();
    const job = this.talentJob();
    const branch = getJobBranches(job).find(({ index }) => index === branchIndex);
    const secondary = current.spec !== undefined;
    if (secondary && (!activeAdvancement(current) || secondarySpecialization(current) !== undefined ||
        current.spec === branchIndex)) return;
    if (!branch || (TALENT_JOB_META[job]?.rank ?? 1) < 2) return;
    const accepted = await this.confirm('talent.specialization.title', 'talent.specialization.choose',
      activeAdvancement(current) ? 'talent.specialization.confirmAdvanced' : 'talent.specialization.confirmChoose',
      { branch: this.i18n.t(talentBranchKey(job, branch, 'name')), job: this.jobDisplayName(current), price: SPEC_RESET_KAFRA_COST },
    );
    const character = this.character();
    if (!accepted || character.id !== current.id || this.talentJob() !== job ||
        character.spec !== current.spec || character.secondarySpec !== current.secondarySpec ||
        activeAdvancement(character) !== activeAdvancement(current)) return;
    this.stateChanged.emit({ character: { ...character, ...(secondary ? { secondarySpec: branchIndex } : { spec: branchIndex }) }, stash: this.stash() });
  }

  async onResetTalents(jobId: JobId): Promise<void> {
    const before = this.character();
    const job = this.talentJob();
    if (!getJobLineage(job).includes(jobId)) return;
    if (!(await this.confirm('talent.actions.reset', 'talent.actions.confirmReset', 'talent.panel.confirmReset'))) return;
    const char = this.character();
    if (char.id !== before.id || this.talentJob() !== job) return;
    const nextTalents = resetJobTalents(char.talents, jobId);
    this.stateChanged.emit({
      character: { ...char, talents: nextTalents },
      stash: this.stash(),
    });
  }

  /** 確認專精重置。點數不足時顯示費用、餘額及不足原因。 */
  /** 一次扣款清除目前職業兩個專精與其天賦。 */
  async onResetSpec(): Promise<void> {
    const before = this.character();
    const job = this.talentJob();
    if (before.spec === undefined || (TALENT_JOB_META[job]?.rank ?? 1) < 2) return;
    const title = 'talent.specialization.reset';
    const message = activeAdvancement(before) ? 'talent.specialization.resetAdvanced' : 'talent.specialization.confirmReset';
    const args = { price: SPEC_RESET_KAFRA_COST, job: this.jobDisplayName(before), kafra: this.stash().kafra };
    if (args.kafra < args.price) {
      await this.overlay.openDialog({
        title: this.i18n.translate(title),
        message: this.i18n.translate(message, args),
        warning: this.i18n.translate('character.panel.youDoNotHaveEnoughKafra'),
        actions: [{ id: 'close', label: this.i18n.translate('global.close') }],
      });
      return;
    }
    if (!(await this.confirm(title, 'talent.actions.confirmReset', message, args))) return;
    const char = this.character();
    if (char.id !== before.id || this.talentJob() !== job || char.spec !== before.spec || char.secondarySpec !== before.secondarySpec) return;
    const res = resetSpecialization(char.talents, job, this.stash().kafra, char.spec);
    if (!res.ok) return;
    this.stateChanged.emit({
      character: { ...char, talents: res.talents, spec: undefined, secondarySpec: undefined },
      stash: { ...this.stash(), kafra: res.kafraRemaining },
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
  /** 符文盤異動：存回角色。 */
  onRuneBoardChange(runeBoard: RuneBoardState): void {
    this.stateChanged.emit({ character: { ...this.character(), runeBoard }, stash: this.stash() });
  }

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

  private async confirm(
    title: string,
    action: string,
    message: string,
    args?: Readonly<Record<string, string | number>>,
  ): Promise<boolean> {
    const answer = await this.overlay.openDialog({
      title: this.i18n.translate(title),
      message: this.i18n.translate(message, args).replaceAll(/<\/?b>/g, ''),
      actions: [
        { id: 'confirm', label: this.i18n.translate(action), primary: true },
        { id: 'cancel', label: this.i18n.translate('global.cancel') },
      ],
    });
    return answer === 'confirm';
  }
}
