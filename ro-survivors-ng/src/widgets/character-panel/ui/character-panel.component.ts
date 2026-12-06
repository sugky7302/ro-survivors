/**
 * 角色綜合面板主元件（widgets/character-panel，對齊原作 #charpanel）。
 * 提供 Base/Job 進度、Gearscore、七個分頁、配裝方案與 ESC 關閉。
 */

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import {
  setItemProtection,
  type AccountStash,
  type EquipmentReference,
} from '@entities/account-stash';
import { socketCard, stripAllCards, unsocketCard } from '@entities/card';
import {
  STAT_MINIMUM,
  CharacterRepository,
  baseExperienceToNext,
  canRaiseStat,
  initialStats,
  jobExperienceToNext,
  remainingStatPoints,
  type Character,
  type PrimaryStat,
} from '@entities/character';
import { COSMETICS_STORAGE_KEY, parseCosmeticCollection, wornCosmetics as getWornCosmetics } from '@entities/cosmetics';
import type { CosmeticCollection, WornCosmetics } from '@entities/cosmetics';
import { ACHIEVEMENT_STORAGE_KEY } from '@entities/achievement';
import type { AchievementProgress } from '@entities/achievement';
import { canEquipPet, parsePetCollection, PET_STORAGE_KEY } from '@entities/pet';
import type { PetCollection } from '@entities/pet';
import { progressRevision, readProgressValue } from '@entities/save-game';
import { getEquipmentById, type EquipmentSlotId } from '@entities/item';
import { getJob } from '@entities/job';
import {
  SPEC_RESET_KAFRA_COST,
  TALENT_JOB_META,
  allocateTalent,
  deallocateTalent,
  getJobBranches,
  getJobLineage,
  getRemainingTalentPoints,
  getTalentById,
  resetJobTalents,
  resetSpecialization,
} from '@entities/talent';
import {
  LoadoutPresetsDialogComponent,
  type ApplyPresetContext,
  type ApplyPresetResult,
} from '@features/loadout-presets';
import { CosmeticWardrobeComponent, isStylistLookAllowed } from '@features/manage-cosmetics';
import { PetRosterComponent } from '@features/manage-pets';
import { LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import { AssetManifestService } from '@shared/lib/assets';
import { TranslatePipe, TranslateService } from '@shared/lib/i18n';
import {
  RoButtonDirective,
  OverlayHostComponent,
  OverlayService,
  RoTabsComponent,
  RoWindowComponent,
  type RoTabItem,
} from '@shared/ui';
import {
  computeCharacterGearScore,
  equipGearItem,
  hasNewEquipmentForCharacter,
  markEquipmentRead,
  moveEquippedCards,
  sellGearItem,
  stripAllEquippedGear,
  stripEquippedCards,
  unequipGearSlot,
} from '../model/character-panel.rules';
import type { CharacterPanelChangeEvent, CharacterPanelTab } from '../model/character-panel.types';
import { CardsTabComponent } from './cards-tab.component';
import { EquipTabComponent } from './equip-tab.component';
import { InvTabComponent } from './inv-tab.component';
import { StatsTabComponent } from './stats-tab.component';
import { TalentsTabComponent } from './talents-tab.component';

@Component({
  selector: 'ro-character-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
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
    StatsTabComponent,
    TalentsTabComponent,
    LoadoutPresetsDialogComponent,
    CosmeticWardrobeComponent,
    PetRosterComponent,
  ],
  host: {
    '(document:keydown.escape)': 'onEscape($event)',
  },
  template: `
    <ro-window
      class="panel-window"
      [windowTitle]="panelTitle()"
      [closable]="true"
      [closeLabel]="'Cerrar' | translate"
      (closed)="closed.emit()"
    >
      <div class="cp-header">
        <b class="cp-lv">Base Lv {{ character().level }}</b>
        <div class="bar exp cp-exp">
          <div [style.width.%]="baseExpPct()"></div>
        </div>
        <div class="muted exp-text">{{ baseExpText() }}</div>
        <div
          class="points-pill"
          [class.none]="statPointsLeft() === 0"
          [style.visibility]="activeTab() === 'stats' ? 'visible' : 'hidden'"
        >
          {{ 'Puntos restantes:' | translate }} {{ statPointsLeft() }}
        </div>

        <b class="cp-lv">Job Lv {{ character().jobLevel }}</b>
        <div class="bar exp job cp-exp">
          <div [style.width.%]="jobExpPct()"></div>
        </div>
        <div class="muted exp-text">{{ jobExpText() }}</div>
        <div
          class="points-pill"
          [class.none]="talentPointsLeft() === 0"
          [style.visibility]="activeTab() === 'talents' ? 'visible' : 'hidden'"
        >
          {{ 'Puntos: {n}/{max}' | translate: { n: talentPointsLeft(), max: character().jobLevel } }}
        </div>
      </div>

      <div class="cp-tabrow">
        <ro-tabs
          [tabs]="tabItems()"
          [activeId]="activeTab()"
          (activeIdChange)="onTabChange($event)"
        />
        <div class="gs-total">
          <span>{{ 'Gearscore' | translate }}</span>
          <b>{{ totalGearScore() }}</b>
        </div>
        <button type="button" roButton size="small" data-testid="open-presets" (click)="presetsOpen.set(true)">
          {{ 'Kafra de presets' | translate }}
        </button>
      </div>

      <div class="cp-tab-body">
        @switch (activeTab()) {
          @case ('equip') {
            <ro-equip-tab
              [character]="character()"
              [stash]="stash()"
              [otherCharacters]="otherCharacters()"
              [wornCosmetics]="effectiveWorn()"
              (equipItem)="onEquipToSlot($event.uid, $event.slotId)"
              (unequipSlot)="onUnequipSlot($event)"
              (stripAll)="onStripAll()"
              (stripEquippedCards)="onStripEquippedCards($event)"
              (readGear)="onReadGear($event)"
              (openSocketCards)="openSocketOverlay($event)"
            />
          }
          @case ('inv') {
            <ro-inv-tab
              [character]="character()"
              [stash]="stash()"
              [otherCharacters]="otherCharacters()"
              (equipItem)="onEquipAuto($event)"
              (toggleProtect)="onToggleProtect($event.uid, $event.safe)"
              (stripCards)="onStripCardsFromGear($event)"
              (openSocketCards)="openSocketOverlay($event)"
              (sellItem)="onSellItem($event)"
              (readGear)="onReadGear($event)"
            />
          }
          @case ('cards') {
            <ro-cards-tab
              [character]="character()"
              [stash]="stash()"
              [socketTargetUid]="socketTargetUid()"
              (openSocketForGear)="socketTargetUid.set($event)"
              (closeSocketOverlay)="socketTargetUid.set(null)"
              (socketCard)="onSocketCard($event.gearUid, $event.slotIndex, $event.cardId)"
              (unsocketCard)="onUnsocketCard($event.gearUid, $event.slotIndex)"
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

      @if (activeTab() !== 'cards' && socketTargetUid()) {
        <ro-cards-tab
          class="socket-only-host"
          [character]="character()"
          [stash]="stash()"
          [socketTargetUid]="socketTargetUid()"
          (closeSocketOverlay)="socketTargetUid.set(null)"
          (socketCard)="onSocketCard($event.gearUid, $event.slotIndex, $event.cardId)"
          (unsocketCard)="onUnsocketCard($event.gearUid, $event.slotIndex)"
        />
      }

      <div roWindowFooter class="btn-row pad cp-foot">
        <button type="button" roButton (click)="closed.emit()">
          {{ 'Volver a Prontera' | translate }}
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
  styles: `
    :host {
      display: block;
    }

    .panel-overlays {
      position: relative;
      z-index: 60;
    }

    .panel-window {
      width: min(960px, calc((100vw - 24px) / var(--ui, 1)));
      max-height: min(920px, calc((100dvh - 16px) / var(--ui, 1)));
    }

    .cp-header {
      display: grid;
      grid-template-columns: auto 1fr auto auto;
      align-items: center;
      gap: 6px 12px;
      margin-bottom: 10px;
      padding: 8px 12px;
      border-radius: 12px;
      background: #fff;
      border: 1px solid var(--ro-line);
    }

    .cp-lv {
      color: var(--ro-blue-2);
      font-size: var(--fs-md);
      font-weight: 900;
      white-space: nowrap;
    }

    .cp-exp {
      height: 10px;
      background: var(--ro-panel-2);
      border-radius: 999px;
      overflow: hidden;
      border: 1px solid var(--ro-line);
    }

    .bar.exp > div {
      height: 100%;
      background: linear-gradient(90deg, #3a5bb4, #6f8fd8 70%, #b3c9f7);
    }

    .bar.exp.job > div {
      background: linear-gradient(90deg, #2f9a68, #48c58a 70%, #a3edc4);
    }

    .exp-text {
      font-size: var(--fs-sm);
      font-weight: 800;
      color: var(--ro-muted);
      white-space: nowrap;
    }

    .points-pill {
      font-weight: 800;
      font-size: var(--fs-xs);
      padding: 2px 10px;
      border-radius: 10px;
      white-space: nowrap;
      color: #2f5fbf;
      background: #e6eeff;
      border: 1px solid #bccdf2;
    }

    .points-pill.none {
      color: var(--ro-muted);
      background: var(--ro-panel-2);
      border-color: var(--ro-line);
    }

    .cp-tabrow {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      margin-bottom: 10px;
    }

    .gs-total {
      display: inline-flex;
      align-items: baseline;
      gap: 6px;
      padding: 4px 12px;
      border-radius: 10px;
      background: #fff;
      border: 1px solid var(--ro-line);
      font-size: var(--fs-xs);
      color: var(--ro-muted);
    }

    .gs-total b {
      color: var(--ro-blue-3);
      font-size: var(--fs-md);
      font-weight: 900;
    }

    .cp-tab-body {
      min-height: 280px;
    }


    .socket-only-host {
      display: contents;
    }

    .cp-foot {
      border-top: 1px solid var(--ro-line);
    }

    @media (max-width: 640px) {
      .cp-header {
        grid-template-columns: auto 1fr;
      }
    }
  `,
})
export class CharacterPanelComponent {
  private readonly overlay = inject(OverlayService);
  private readonly assets = inject(AssetManifestService);
  private readonly characters = inject(CharacterRepository);
  private readonly i18n = inject(TranslateService);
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

  readonly stateChanged = output<CharacterPanelChangeEvent>();
  readonly backRequested = output<void>();
  readonly closed = output<void>();

  readonly socketTargetUid = signal<string | null>(null);
  readonly presetsOpen = signal<boolean>(false);
  readonly presetContext = computed<ApplyPresetContext>(() => ({
    otherCharacters: this.otherCharacters(),
    ownedPets: this.effectiveOwnedPets(),
    isValidClothDye: (cloth) => this.canUsePresetDye(cloth),
  }));

  readonly panelTitle = computed(
    () => `${this.character().name} · ${this.jobDisplayName(this.character())}`,
  );

  readonly baseExpNeeded = computed(() => Math.max(1, baseExperienceToNext(this.character().level)));
  readonly jobExpNeeded = computed(() => Math.max(1, jobExperienceToNext(this.character().jobLevel)));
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

  readonly totalGearScore = computed(() =>
    computeCharacterGearScore(this.character(), this.stash()),
  );

  readonly hasNewEquip = computed(() =>
    hasNewEquipmentForCharacter(this.character(), this.stash()),
  );

  readonly tabItems = computed<readonly RoTabItem[]>(() => {
    const hasNew = this.hasNewEquip();
    return [
      { id: 'equip', label: this.i18n.translate('Equipo'), hasNew },
      { id: 'inv', label: this.i18n.translate('Inventario'), hasNew },
      { id: 'cards', label: this.i18n.translate('Cartas') },
      { id: 'pets', label: this.i18n.translate('Pets') },
      { id: 'cos', label: this.i18n.translate('Cosméticos') },
      { id: 'stats', label: this.i18n.translate('Estado') },
      { id: 'talents', label: this.i18n.translate('Job') },
    ];
  });

  onEscape(event: Event): void {
    if (event.defaultPrevented || this.overlay.activeDialog()) return;
    if (this.presetsOpen()) {
      event.preventDefault();
      this.presetsOpen.set(false);
      return;
    }
    if (this.socketTargetUid()) {
      event.preventDefault();
      this.socketTargetUid.set(null);
      return;
    }
    this.closed.emit();
  }

  onTabChange(tabId: string): void {
    this.activeTab.set(tabId as CharacterPanelTab);
  }

  onReadGear(uid: string): void {
    const character = this.character();
    const stash = markEquipmentRead(this.stash(), uid, character.id);
    if (stash !== this.stash()) this.stateChanged.emit({ character, stash });
  }

  openSocketOverlay(gearUid: string): void {
    this.socketTargetUid.set(gearUid);
  }

  async onEquipToSlot(uid: string, slotId: EquipmentSlotId): Promise<void> {
    const before = this.character();
    const fromUid = before.equipped[slotId];
    const stash = this.stash();
    const from = stash.inventory.find((gear) => gear.uid === fromUid);
    const to = stash.inventory.find((gear) => gear.uid === uid);
    const oldCount = from?.cards.filter(Boolean).length ?? 0;
    const openSlots = to?.cards.filter((card) => card === null).length ?? 0;
    let moveCards = false;
    if (from && to && from !== to && oldCount && openSlots) {
      const oldName = this.i18n.itemName(getEquipmentById(from.itemId)?.name ?? String(from.itemId));
      const newName = this.i18n.itemName(getEquipmentById(to.itemId)?.name ?? String(to.itemId));
      const oldText = this.i18n.translate(oldCount === 1 ? '{old} lleva 1 carta encajada.' : '{old} lleva {n} cartas encajadas.', { old: oldName, n: oldCount });
      const moveText = this.i18n.translate(openSlots >= oldCount ? '¿Las pasas a {new}?' : '¿Pasas {n} a {new}? Las demás se quedan en la pieza que quitas.', { new: newName, n: openSlots });
      const choice = await this.overlay.openDialog({
        title: this.i18n.translate('Cambiar equipo'), message: `${oldText} ${moveText}`,
        actions: [
          { id: 'keep', label: this.i18n.translate('Dejarlas') },
          { id: 'move', label: this.i18n.translate('Pasar cartas'), primary: true },
          { id: 'cancel', label: this.i18n.translate('Cancelar') },
        ],
      });
      if (choice !== 'keep' && choice !== 'move') return;
      moveCards = choice === 'move';
    }
    const character = this.character();
    const currentStash = this.stash();
    if (character.id !== before.id || character.equipped[slotId] !== fromUid) return;
    const res = equipGearItem(character, currentStash, uid, slotId, this.otherCharacters());
    if (!res.ok) return;
    const next = moveCards ? moveEquippedCards(currentStash, fromUid, uid) : currentStash;
    this.stateChanged.emit({ character: res.character, stash: markEquipmentRead(next, uid, character.id) });
  }

  onEquipAuto(uid: string): void {
    const res = equipGearItem(
      this.character(),
      this.stash(),
      uid,
      undefined,
      this.otherCharacters(),
    );
    if (res.ok) {
      this.stateChanged.emit({ character: res.character, stash: markEquipmentRead(this.stash(), uid, res.character.id) });
    }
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
      ? 'Se va a quitar 1 carta del equipo que llevas puesto. Vuelve a tu álbum.'
      : 'Se van a quitar {n} cartas de todo el equipo que llevas puesto. Vuelven a tu álbum.';
    if (!(await this.confirm('Quitar todas las cartas', 'Quitar cartas', message, { n: count }))) return;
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
    if (!gear) return;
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

  onSocketCard(gearUid: string, slotIndex: number, cardId: number): void {
    const gear = this.stash().inventory.find((g) => g.uid === gearUid);
    if (!gear) return;
    const def = getEquipmentById(gear.itemId);
    if (!def) return;
    const res = socketCard(gear.cards, this.stash().cards, slotIndex, cardId, def.slot);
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
    if (!gear) return;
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

  onAllocateTalent(talentId: string): void {
    const char = this.character();
    const job = this.talentJob();
    const node = getTalentById(talentId);
    if (node?.job === job && (TALENT_JOB_META[job]?.rank ?? 1) >= 2 && char.spec === undefined) return;
    const res = allocateTalent(talentId, job, char.jobLevel, char.talents, char.spec);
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

  async onChooseSpec(branchIndex: number): Promise<void> {
    const current = this.character();
    const job = this.talentJob();
    const branch = getJobBranches(job).find(({ index }) => index === branchIndex);
    if (!branch || current.spec !== undefined || (TALENT_JOB_META[job]?.rank ?? 1) < 2) return;
    const accepted = await this.confirm('Especialización', 'Elegir',
      '¿Especializarte en <b>{branch}</b>? Solo podrás poner puntos en esa rama de {job}: suma sus 2 skills. Para cambiarla, reiníciala en este panel ({price} Puntos Kafra).',
      { branch: this.i18n.translate(branch.name), job: this.jobDisplayName(current), price: SPEC_RESET_KAFRA_COST },
    );
    const character = this.character();
    if (!accepted || character.id !== current.id || this.talentJob() !== job || character.spec !== undefined) return;
    this.stateChanged.emit({ character: { ...character, spec: branchIndex }, stash: this.stash() });
  }

  async onResetTalents(jobId: string): Promise<void> {
    const before = this.character();
    const job = this.talentJob();
    if (!getJobLineage(job).includes(jobId)) return;
    if (!(await this.confirm('Reiniciar talentos', 'Reiniciar', '¿Reiniciar todos los talentos? Recuperas todos los puntos.'))) return;
    const char = this.character();
    if (char.id !== before.id || this.talentJob() !== job) return;
    const nextTalents = resetJobTalents(char.talents, jobId);
    this.stateChanged.emit({
      character: { ...char, talents: nextTalents },
      stash: this.stash(),
    });
  }

  async onResetSpec(): Promise<void> {
    const before = this.character();
    const job = this.talentJob();
    if (before.spec === undefined || (TALENT_JOB_META[job]?.rank ?? 1) < 2) return;
    const title = 'Reiniciar especialización';
    const message = '¿Reiniciar la especialización por {price} Puntos Kafra? Recuperas los puntos de tus árboles de {job} y vuelves a elegir una de sus tres ramas. Tienes {kafra}.';
    const args = { price: SPEC_RESET_KAFRA_COST, job: this.jobDisplayName(before), kafra: this.stash().kafra };
    if (args.kafra < args.price) {
      await this.overlay.openDialog({
        title: this.i18n.translate(title),
        message: `${this.i18n.translate(message, args)}\n${this.i18n.translate('No tienes Puntos Kafra suficientes.')}`,
        actions: [{ id: 'close', label: this.i18n.translate('Cerrar') }],
      });
      return;
    }
    if (!(await this.confirm(title, 'Reiniciar', message, args))) return;
    const char = this.character();
    if (char.id !== before.id || this.talentJob() !== job || char.spec !== before.spec) return;
    const res = resetSpecialization(char.talents, job, this.stash().kafra, char.spec);
    if (!res.ok) return;
    this.stateChanged.emit({
      character: { ...char, talents: res.talents, spec: undefined },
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

  onPresetApplied(result: ApplyPresetResult): void {
    this.stateChanged.emit({
      character: result.character,
      stash: result.stash,
      wornCosmetics: result.wornCosmetics,
    });
  }

  private jobDisplayName(character: Character): string {
    const job = getJob(character.promotion ?? character.job);
    const feminineName = character.look.gender === 'f' ? job?.nameF : undefined;
    return this.i18n.translate(feminineName ?? job?.name ?? character.job);
  }

  private canUsePresetDye(cloth: number): boolean {
    const manifest = this.assets.manifest();
    if (!manifest) return false;
    const character = this.character();
    const achievement = this.readProgress(ACHIEVEMENT_STORAGE_KEY) as Partial<AchievementProgress> | undefined;
    const bestFloor = Math.max(0, ...this.characters.read().filter(({ id }) => id !== 'dev').map((entry) => {
      const tower = entry['endless'];
      return tower && typeof tower === 'object' && 'best' in tower && typeof tower.best === 'number' ? tower.best : 0;
    }));
    return isStylistLookAllowed(manifest, character, { ...character.look, cloth }, achievement?.dyes ?? [], bestFloor);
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
        { id: 'cancel', label: this.i18n.translate('Cancelar') },
      ],
    });
    return answer === 'confirm';
  }
}
