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
import {
  allocateTalent,
  deallocateTalent,
  getRemainingTalentPoints,
  resetJobTalents,
  resetSpecialization,
} from '@entities/talent';
import {
  LoadoutPresetsDialogComponent,
  type ApplyPresetResult,
} from '@features/loadout-presets';
import { CosmeticWardrobeComponent } from '@features/manage-cosmetics';
import { PetRosterComponent } from '@features/manage-pets';
import { LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import { TranslatePipe, TranslateService } from '@shared/lib/i18n';
import {
  RoButtonDirective,
  RoTabsComponent,
  RoWindowComponent,
  type RoTabItem,
} from '@shared/ui';
import {
  clearNewEquipmentFlags,
  computeCharacterGearScore,
  equipGearItem,
  hasNewEquipmentForCharacter,
  sellGearItem,
  stripAllEquippedGear,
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
  imports: [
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
        <div class="muted exp-text">{{ character().exp }} / {{ baseExpNeeded() }}</div>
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
        <div class="muted exp-text">{{ character().jobExp }} / {{ jobExpNeeded() }}</div>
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
        <button type="button" roButton (click)="backRequested.emit()">
          {{ 'Cambiar personaje' | translate }}
        </button>
        <span class="spacer"></span>
        <button type="button" roButton (click)="presetsOpen.set(true)">
          {{ 'Kafra de presets' | translate }}
        </button>
        <button type="button" roButton variant="primary" (click)="closed.emit()">
          {{ 'Cerrar' | translate }}
        </button>
      </div>
    </ro-window>

    @if (presetsOpen()) {
      <ro-loadout-presets-dialog
        [character]="character()"
        [stash]="stash()"
        [wornCosmetics]="effectiveWorn()"
        [applyContext]="{ otherCharacters: otherCharacters(), ownedPets: effectiveOwnedPets() }"
        (applied)="onPresetApplied($event)"
        (closed)="presetsOpen.set(false)"
      />
    }
  `,
  styles: `
    :host {
      display: block;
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
      font-size: var(--fs-xs);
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

  readonly stateChanged = output<CharacterPanelChangeEvent>();
  readonly backRequested = output<void>();
  readonly closed = output<void>();

  readonly socketTargetUid = signal<string | null>(null);
  readonly presetsOpen = signal<boolean>(false);

  readonly panelTitle = computed(
    () => `${this.i18n.translate('Personaje')} · ${this.character().name}`,
  );

  readonly baseExpNeeded = computed(() => Math.max(1, baseExperienceToNext(this.character().level)));
  readonly jobExpNeeded = computed(() => Math.max(1, jobExperienceToNext(this.character().jobLevel)));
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
      this.character().job,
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
    const next = tabId as CharacterPanelTab;
    this.activeTab.set(next);
    if ((next === 'equip' || next === 'inv') && this.hasNewEquip()) {
      const cleaned = clearNewEquipmentFlags(this.stash(), this.character().id);
      if (cleaned !== this.stash()) {
        this.stateChanged.emit({ character: this.character(), stash: cleaned });
      }
    }
  }

  openSocketOverlay(gearUid: string): void {
    this.socketTargetUid.set(gearUid);
  }

  onEquipToSlot(uid: string, slotId: EquipmentSlotId): void {
    const res = equipGearItem(
      this.character(),
      this.stash(),
      uid,
      slotId,
      this.otherCharacters(),
    );
    if (res.ok) {
      this.stateChanged.emit({ character: res.character, stash: this.stash() });
    }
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
      this.stateChanged.emit({ character: res.character, stash: this.stash() });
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
    const res = allocateTalent(talentId, char.job, char.jobLevel, char.talents, char.spec);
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

  onResetTalents(jobId: string): void {
    const char = this.character();
    const nextTalents = resetJobTalents(char.talents, jobId);
    this.stateChanged.emit({
      character: { ...char, talents: nextTalents },
      stash: this.stash(),
    });
  }

  onResetSpec(): void {
    const char = this.character();
    const res = resetSpecialization(char.talents, char.job, this.stash().kafra, char.spec);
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
}
