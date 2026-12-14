import { baseStatsText, gainRows, rateOf } from '../model/refinement-preview';
/**
 * 鐵匠忽克連視窗（#smith / Herrero Hollgrehenn）。
 * 對齊原作 main-B5fPZH1M.js 的 `WU()`：分頁含數量、未選取狀態、物品列（卡槽 ◆◇／狀態／GS）、
 * 選取後的裝備卡、點數費用、+1～+15 精煉階梯、攻防預覽與結果回饋。
 */

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChildren,
} from '@angular/core';
import { GearSocketPanelComponent, type CharacterPanelChangeEvent } from '../../character-panel';
import { zenyToKafra, type AccountStash, type EquipmentReference, type GearInstance } from '@game/inventory';
import type { Character } from '@game/characters';
import {
  FORGE_MAX_REFINE, FORGE_QUALITIES, FORGE_REROLL_LIMIT, FORGE_REROLL_ORE, forgeCraftState, forgeAffixAt,
  forgeRuleAt, readForgeState, ForgeQuality, type ForgeRoll, REFINE_ORES,
  type Imprint, previewImprints, extractImprints, graftChoices, graftImprint,
  craftWithFp, fpOffers, type FpOffer, BASE_LIMITS, promotionBranches, promoteBase, type BaseProgress,
  formatItemDisplayName, getEquipmentById, getRefineKind,
  type GearAffix, type ForgeSocketQuote, quoteForgeSocket, quoteTieredForgeCraft, RUNES, type RuneId,
  canManageGearSockets, ForgeSocketKind, craftRune, getBlacksmithRefinePreview, getBlacksmithSocketOffer, openBlacksmithSocket,
  settleForgeAffix, payForgeLock, payForgeReroll, settleForgeReroll, isRefinableGear, performLocalRefine,
  type BlacksmithRefineOutcome, FORGE_LOCK_KAFRA_COST, forgeRerollKafraCost, blacksmithDismantleDust,
  blacksmithUpgradeDraft, canDismantleGear, dismantleBlacksmithGear, performBlacksmithUpgrade,
} from '@game/equipment';
import { formatAffix, formatForgeSkillAffix, formatSlotGearAffix, gearMetaText } from '@web/ui/item';
import { GearSlotKind } from '@game/items';
import { buildGearTooltip, computeGearInstanceScore } from '@web/ui/inspect-gear';
import { AssetManifestService, resolveManifestItemIconUrl } from '@web/adapters/assets';
import { localeKeySegment, TranslatePipe, TranslateService } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import {
  RoGearIconComponent, DetailFooterComponent, OverlayService, RoButtonDirective,
  RoQualityTooltipDirective, RoTabsComponent, RoWindowComponent, type QualityTooltipContent,
} from '@web/ui/controls';
import { BlacksmithUpgradePanelComponent } from './blacksmith-upgrade-panel.component';

/** 保存一次精煉所更新的角色與庫存。 */
export interface BlacksmithChangeEvent {
  readonly character: Character;
  readonly stash: AccountStash;
  readonly outcome: BlacksmithRefineOutcome;
}

const SmithFilter = {
  All: 'all',
  Weapon: 'weapon',
  Armor: 'armor',
} as const;

/** 鐵匠裝備清單的篩選條件。 */
type SmithFilter = (typeof SmithFilter)[keyof typeof SmithFilter];
const DEFAULT_FILTER: SmithFilter = 'all';

/** 鐵匠工作頁籤及其顯示順序。 */
const WORK_TABS = ['refine', 'sockets', 'forge', 'runes', 'upgrade', 'dismantle'] as const;
/** 每項服務下的實際操作，沿用現有儲存值。 */
type WorkTab = typeof WORK_TABS[number];

const SERVICES = [
  { id: 'refine', operations: ['refine', 'upgrade', 'dismantle'] },
  { id: 'forge', operations: ['forge'] },
  { id: 'sockets', operations: ['sockets', 'runes'] },
] satisfies { id: WorkTab; operations: WorkTab[] }[];

const SOCKET_TAB: WorkTab = 'sockets';
const TAB_SETTING = 'ro-survivors:blacksmith-tab';

const TAB_LABELS: Readonly<Record<WorkTab, string>> = {
  refine: 'npc.blacksmith.refine',
  forge: 'equipment.forge.workshop',
  sockets: 'equipment.sockets.openTitle',
  runes: 'equipment.rune.craft',
  upgrade: 'npc.blacksmith.upgrade.title',
  dismantle: 'npc.blacksmith.upgrade.dismantle',
};

/** 原作 D7 / a$：裝備欄位的翻譯 key。 */
const GEAR_SLOT_KEYS: Readonly<Record<GearSlotKind, string>> = {
  [GearSlotKind.HeadTop]: 'npc.inventory.slot.head',
  [GearSlotKind.HeadMid]: 'npc.inventory.slot.head',
  [GearSlotKind.HeadLow]: 'npc.inventory.slot.head',
  [GearSlotKind.Armor]: 'npc.inventory.slot.armor',
  [GearSlotKind.Weapon]: 'npc.inventory.slot.weapon',
  [GearSlotKind.Shield]: 'npc.inventory.slot.shield',
  [GearSlotKind.Garment]: 'npc.inventory.slot.garment',
  [GearSlotKind.Shoes]: 'npc.inventory.slot.shoes',
  [GearSlotKind.Acc]: 'npc.inventory.slot.accessory',
};

/** 顯示裝備分類和可操作件數。 */
interface SmithTab {
  readonly id: SmithFilter;
  readonly nameKey: string;
  readonly count: number;
  readonly disabled: boolean;
}

@Component({
  selector: 'ro-blacksmith-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GearSocketPanelComponent, RoGearIconComponent, RoWindowComponent, RoButtonDirective, RoQualityTooltipDirective, RoTabsComponent, DetailFooterComponent, TranslatePipe, BlacksmithUpgradePanelComponent],
  templateUrl: './blacksmith-dialog.component.html',
  styleUrls: ['../../../../../shared/styles/ro-workshop.css', './blacksmith-dialog.component.css'],
})
/** 以同一個庫存更新提交扣款或選擇已保存的詞條。 */
export class BlacksmithDialogComponent {
  readonly limits = BASE_LIMITS;
  readonly branches = promotionBranches;

  /** 只提交目前選取裝備的升階交易，避免重複付款。 */
  promote(gear: GearInstance, branch: NonNullable<BaseProgress['branch']>): void {
    if (this.saving() || gear !== this.selectedGear()) return;
    const next = promoteBase(this.stash(), gear, branch, this.character().id, this.otherCharacters());
    if (next) this.emitStash(next);
  }

  /** 原作 `j$`：依角色記住上次選取的物品。 */
  private static readonly lastSelection = new Map<string, string>();

  private readonly manifestService = inject(AssetManifestService);
  private readonly i18n = inject(TranslateService);
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly runeCards = viewChildren<ElementRef<HTMLButtonElement>>('runeCard');

  readonly character = input.required<Character>();
  readonly stash = input.required<AccountStash>();
  readonly otherCharacters = input<readonly EquipmentReference[]>([]);

  readonly refined = output<BlacksmithChangeEvent>();
  readonly closed = output<void>();
  readonly stashChanged = output<{ readonly stash: AccountStash }>();

  readonly socketUid = input<string | null>(null);
  readonly socketChanged = output<CharacterPanelChangeEvent>();
  protected readonly operationLabels = TAB_LABELS;
  readonly activeTab = signal<WorkTab>(this.initialTab());
  readonly service = computed(() => SERVICES.find(group => group.operations.some(id => id === this.activeTab()))!);
  readonly workTabs = computed(() => SERVICES.map(({ id }) => ({
    id, label: this.i18n.t('npc.blacksmith.services.' + id),
  })));
  readonly activeLabel = computed(() => this.i18n.t(TAB_LABELS[this.activeTab()]));
  readonly sectionKey = computed(() => 'npc.blacksmith.work.' + this.activeTab());
  readonly filter = signal<SmithFilter>(DEFAULT_FILTER);
  readonly selectedUid = signal<string | null>(null);
  readonly lastMessage = signal<{ readonly ok: boolean; readonly text: string } | null>(null);

  private readonly upgradeOverlay = inject(OverlayService);
  protected readonly ForgeQuality = ForgeQuality;
  protected readonly dismantleDust = blacksmithDismantleDust;
  protected readonly forgeRuleAt = forgeRuleAt;
  readonly lockCost = FORGE_LOCK_KAFRA_COST;
  readonly runeCost = zenyToKafra;
  readonly rerollCost = forgeRerollKafraCost;
  readonly selectedChoice = signal<number | null>(null);
  readonly upgradeChoices = signal<Readonly<Record<string, number>>>({});
  readonly rerollIndex = signal<number | null>(null);
  readonly saving = signal(false);

  /** 載入裝備文字並優先回到尚未選詞的裝備。 */
  constructor() {
    void this.i18n.preloadDomains(['npc', 'equipment', 'skill', 'attribute', 'card']);
    void this.manifestService.load().catch(() => undefined);
    effect(() => {
      const uid = this.socketUid();
      if (uid) {
        this.activeTab.set(SOCKET_TAB);
        this.selectedUid.set(uid);
      }
    });
    effect(() => {
      const charId = this.character().id;
      if (this.filterTabs().some((filter) => filter.id === this.filter() && filter.disabled)) {
        this.filter.set(DEFAULT_FILTER);
      }
      if (this.selectedUid() !== null) return;
      const pending = this.candidateItems().find((gear) => {
        const state = readForgeState(gear);
        return state?.pending || state?.reroll || gear.qualityUpgrade?.craft?.pending;
      });
      const saved = pending?.uid ?? BlacksmithDialogComponent.lastSelection.get(charId);
      if (saved && this.candidateItems().some((g) => g.uid === saved)) {
        this.selectedUid.set(saved);
      }
    });
  }

  /** 讀取上次使用的頁籤。儲存空間不可用時開啟精煉。 */
  private initialTab(): WorkTab {
    try {
      const saved = this.storage.read(TAB_SETTING);
      return WORK_TABS.find((tab) => tab === saved) ?? 'refine';
    } catch {
      return 'refine';
    }
  }

  readonly ladderSteps = Array.from({ length: FORGE_MAX_REFINE }, (_, i) => i + 1);

  /** 列出可進行這項作業的裝備。材料與卡普拉點數只限制提交。 */
  readonly candidates = computed<readonly GearInstance[]>(() => {
    const tab = this.activeTab();
    if (tab === 'runes') return [];

    const char = this.character();
    const stash = this.stash();
    const equippedSet = new Set(Object.values(char.equipped));
    const otherEquipped = new Set(this.otherCharacters()
      .filter(({ id }) => id !== char.id)
      .flatMap(({ equipped }) => Object.values(equipped)));

    return stash.inventory
      .filter((gear) => {
        if (tab === 'upgrade') return !!blacksmithUpgradeDraft(gear, char.id, this.otherCharacters());
        if (tab === 'dismantle') return blacksmithDismantleDust(gear) > 0 && (!gear.owner || gear.owner === char.id);
        if (tab === 'forge' && gear.baseProgress) {
          return !gear.unid && (!gear.owner || gear.owner === char.id) && !otherEquipped.has(gear.uid);
        }
        if (tab === 'forge' && gear.qualityUpgrade) {
          return !gear.unid && (!gear.owner || gear.owner === char.id) && !otherEquipped.has(gear.uid) &&
            !!quoteTieredForgeCraft(gear);
        }
        if (!isRefinableGear(gear, char.id) || otherEquipped.has(gear.uid)) return false;
        if (tab === 'sockets') {
          return canManageGearSockets(gear, char.id, this.otherCharacters()) ||
            [ForgeSocketKind.Card, ForgeSocketKind.Rune].some((kind) => {
            const quote = quoteForgeSocket(gear, kind);
            return quote !== undefined && quote.opened < quote.limit;
          });
        }

        if (tab === 'forge') {
          const state = readForgeState(gear);
          return !!(state?.pending || state?.reroll || forgeCraftState(gear)?.rolls.length);
        }

        const preview = getBlacksmithRefinePreview(gear, stash);
        return !!preview && (preview.currentLevel < preview.maxLevel || promotionBranches(gear).length > 0) &&
          !preview.forge?.state.pending && !preview.forge?.state.reroll && !gear.qualityUpgrade?.craft?.pending;
      })
      .sort((a, b) => {
        const eqDiff = Number(equippedSet.has(b.uid)) - Number(equippedSet.has(a.uid));
        return eqDiff || (b.refine ?? 0) - (a.refine ?? 0) || (b.quality ?? 0) - (a.quality ?? 0);
      });
  });

  readonly candidateItems = computed<readonly GearInstance[]>(() => {
    const flt = this.filter();
    if (flt === SmithFilter.All) return this.candidates();
    return this.candidates().filter((gear) => getRefineKind(getEquipmentById(gear.itemId)) === flt);
  });

  readonly filterTabs = computed<readonly SmithTab[]>(() => {
    const list = this.candidates();
    const counts: Record<SmithFilter, number> = { all: list.length, weapon: 0, armor: 0 };
    for (const gear of list) {
      const kind = getRefineKind(getEquipmentById(gear.itemId));
      if (kind === 'weapon') counts.weapon += 1;
      else if (kind === 'armor') counts.armor += 1;
    }
    return [
      { id: 'all', nameKey: 'npc.inventory.filter.all', count: counts.all, disabled: false },
      { id: 'weapon', nameKey: 'npc.inventory.filter.weapons', count: counts.weapon, disabled: counts.weapon === 0 },
      { id: 'armor', nameKey: 'npc.inventory.filter.armors', count: counts.armor, disabled: counts.armor === 0 },
    ];
  });

  private readonly candidateIndex = computed(() => new Map(this.candidateItems().map(item => [item.uid, item])));

  /** 只顯示仍屬於目前篩選結果的選取裝備。 */
  readonly selectedGear = computed<GearInstance | null>(() => {
    const uid = this.selectedUid();
    if (!uid) return null;
    return this.candidateIndex().get(uid) ?? null;
  });

  readonly imprintId = signal('');
  readonly workshop = computed(() => ({
    stash: this.stash(), owner: this.character(), others: this.otherCharacters(),
  }));
  readonly chosenImprint = computed(() => this.stash().imprints?.find(mark => mark.id === this.imprintId()));
  readonly sources = computed(() => {
    const gear = this.selectedGear();
    return gear ? previewImprints(this.workshop(), gear) : [];
  });
  readonly grafts = computed(() => {
    const gear = this.selectedGear();
    const mark = this.chosenImprint();
    return gear && mark ? graftChoices(this.workshop(), gear, mark) : [];
  });

  /** 使用預覽對應的來源實例，成功後一次提交退庫與印記。 */
  extract(gear: GearInstance): void {
    if (this.saving() || gear !== this.selectedGear()) return;
    const next = extractImprints(this.workshop(), gear);
    if (next) this.emitStash(next);
  }

  /** 確認覆蓋指定欄，提交後清除已消耗的印記選擇。 */
  graft(gear: GearInstance, mark: Imprint, index: number): void {
    if (this.saving() || gear !== this.selectedGear() || mark !== this.chosenImprint()) return;
    const next = graftImprint(this.workshop(), gear, mark, index);
    if (next) {
      this.imprintId.set('');
      this.emitStash(next);
    }
  }

  /** 只在選取裝備或庫存變更時重算鑄造候選。 */
  readonly fpOptions = computed(() => {
    const gear = this.selectedGear();
    return gear && this.activeTab() === 'forge' ? fpOffers(this.stash(), gear) : [];
  });

  /** 將詞綴、FP 與碎片變更一次交給廣場保存。 */
  applyFp(gear: GearInstance, offer: FpOffer): void {
    if (this.saving() || this.selectedGear() !== gear) return;
    const next = craftWithFp(this.stash(), gear, offer, this.character().id, this.otherCharacters());
    if (next) this.emitStash(next);
  }

  readonly preview = computed(() => {
    const gear = this.selectedGear();
    return gear ? getBlacksmithRefinePreview(gear, this.stash()) : null;
  });

  /** 在鑄造頁預覽已升階裝備的逐條重擲與已付費候選。 */
  readonly tieredForge = computed(() => {
    const gear = this.selectedGear();
    return this.activeTab() === 'forge' && gear ? quoteTieredForgeCraft(gear) : undefined;
  });

  /** 只為選取的可升階裝備預覽候選。 */
  readonly upgrade = computed(() => {
    const gear = this.selectedGear();
    return this.activeTab() === 'upgrade' && gear
      ? blacksmithUpgradeDraft(gear, this.character().id, this.otherCharacters()) : undefined;
  });

  /** 資源足夠且每組選齊才可結算。 */
  readonly canUpgrade = computed(() => {
    const draft = this.upgrade();
    if (!draft || this.footerHasShortage()) return false;
    const choices = this.upgradeChoices();
    return [...draft.affixes, ...draft.effects].every((group) => group.options[choices[group.id] ?? -1] !== undefined);
  });

  /** 受保護或仍有貴重鑲嵌物的裝備需先處理。 */
  readonly canDismantle = computed(() => {
    const gear = this.selectedGear();
    return this.activeTab() === 'dismantle' && !!gear &&
      canDismantleGear(this.stash(), gear, this.character(), this.otherCharacters());
  });

  /** 顯示升階清單中目前與下一階的品質名稱。 */
  protected qualityName(quality: number): string {
    return this.i18n.t('equipment.forge.quality.' + FORGE_QUALITIES[quality as ForgeQuality].key);
  }

  /** 提交已選齊的升階，交由廣場同筆保存。 */
  protected onUpgrade(): void {
    const draft = this.upgrade();
    if (!draft || !this.canUpgrade() || this.saving()) return;
    const stash = performBlacksmithUpgrade(this.stash(), this.character(), this.otherCharacters(),
      draft.gear.uid, draft.quality, this.upgradeChoices());
    if (stash) {
      this.upgradeChoices.set({});
      this.emitStash(stash);
    }
  }

  /** 確認後重新檢查分解資格，避免舊確認視窗重送。 */
  protected async onDismantle(): Promise<void> {
    const gear = this.selectedGear();
    if (!gear || !this.canDismantle() || this.saving()) return;
    const choice = await this.upgradeOverlay.openDialog({
      title: this.i18n.t('npc.blacksmith.upgrade.dismantle'),
      message: this.i18n.t('npc.blacksmith.upgrade.dismantleConfirm', {
        name: this.displayName(gear), count: this.dismantleDust(gear),
      }),
      actions: [
        { id: 'dismantle', label: this.i18n.t('npc.blacksmith.upgrade.dismantle'), danger: true },
        { id: 'cancel', label: this.i18n.t('global.close') },
      ],
    });
    if (choice !== 'dismantle' || this.saving()) return;
    const stash = dismantleBlacksmithGear(this.stash(), this.character(), this.otherCharacters(), gear.uid);
    if (stash) this.emitStash(stash);
  }

  /** 合成選單列出全套配方。 */
  readonly runeIds = Object.keys(RUNES) as readonly RuneId[];
  /** 合成按鈕使用目前配方的固定價格。 */
  readonly runeRecipes = RUNES;
  /** 選擇配方時先預覽，再由表單確認。 */
  readonly selectedRune = signal<RuneId>('poringGel');
  readonly focusedRune = signal<RuneId>('poringGel');

  /** 點選或啟動卡片時更新配方，供底部按鈕確認。 */
  selectRune(id: RuneId): void {
    this.focusedRune.set(id);
    this.selectedRune.set(id);
  }

  /** 以方向鍵巡覽符文卡片。按下 Enter 採用目前聚焦的配方。 */
  onRuneKeydown(event: KeyboardEvent, id: RuneId): void {
    const index = this.runeIds.indexOf(id);
    const count = this.runeIds.length;
    let offset: number;
    switch (event.key) {
      case 'Enter':
        event.preventDefault();
        this.selectRune(id);
        return;
      case 'ArrowUp':
      case 'ArrowLeft': offset = -1; break;
      case 'ArrowDown':
      case 'ArrowRight': offset = 1; break;
      default: return;
    }
    event.preventDefault();
    const next = (index + offset + count) % count;
    this.focusedRune.set(this.runeIds[next]!);
    this.runeCards()[next]?.nativeElement.focus();
  }

  /** 將合成及圖鑑變更交給廣場保存。 */
  onCraftRune(): void {
    if (this.saving()) return;
    const stash = craftRune(this.stash(), this.selectedRune());
    if (stash) this.emitStash(stash);
  }

  /** 顯示三類孔位庫存、價格及開孔資格。 */
  readonly socketOffers = computed(() => {
    const gear = this.selectedGear();
    if (!gear) return [];
    return [ForgeSocketKind.Card, ForgeSocketKind.Rune].flatMap((kind) => {
      const offer = getBlacksmithSocketOffer(gear, this.stash(), kind);
      return offer ? [offer] : [];
    });
  });

  /** 依資源種類翻譯開孔材料。 */
  socketMaterial(offer: Pick<ForgeSocketQuote, 'material'>): string {
    return offer.material === undefined ? this.i18n.t('equipment.sockets.fragments') : this.oreName(offer.material);
  }

  /** 依開孔報價指出材料、卡普拉點數或兩者不足。 */
  socketShortage(offer: { readonly kafra: number; readonly count: number; readonly owned: number }): string | undefined {
    const materials = offer.owned < offer.count;
    const kafra = this.stash().kafra < offer.kafra;
    if (materials && kafra) return 'npc.workshop.shortBoth';
    if (materials) return 'npc.workshop.shortMaterial';
    if (kafra) return 'npc.workshop.shortKafra';
    return undefined;
  }

  /** 只在底部提示描述精煉或合成所缺的資源時標紅。 */
  protected footerHasShortage(): boolean {
    const stash = this.stash();
    if (this.activeTab() === 'runes') {
      const recipe = this.runeRecipes[this.selectedRune()];
      return (stash.runeFragments ?? 0) < recipe.fragments || stash.kafra < this.runeCost(recipe.zeny);
    }
    const upgrade = this.upgrade();
    if (upgrade) return stash.kafra < upgrade.kafra || (stash.forgeDust ?? 0) < upgrade.dust;
    const quote = this.activeTab() === 'refine' ? this.preview() : null;
    return !!quote && stash.kafra < quote.kafra;
  }

  /** 預覽重擲所缺的資源。已付費的選詞視窗不呼叫此方法。 */
  protected forgeShortage(quality: ForgeQuality): string | undefined {
    const stash = this.stash();
    const oreMissing = (stash.materials[FORGE_REROLL_ORE] ?? 0) < 1;
    const kafraMissing = stash.kafra < this.rerollCost(quality);
    if (oreMissing && kafraMissing) return 'npc.workshop.shortBoth';
    if (oreMissing) return 'npc.workshop.shortMaterial';
    if (kafraMissing) return 'npc.workshop.shortKafra';
    return undefined;
  }

  /** 把開孔及費用一起交給廣場保存。 */
  onOpenSocket(kind: ForgeSocketKind): void {
    const gear = this.selectedGear();
    if (!gear || this.saving()) return;
    if (kind === ForgeSocketKind.Jewel) return;
    const stash = openBlacksmithSocket(this.stash(), gear, kind, this.character().id, this.otherCharacters());
    if (stash) this.emitStash(stash);
  }

  /** 切換作業並保留仍可操作的裝備。 */
  selectTab(id: string): void {
    const tab = WORK_TABS.find((entry) => entry === id);
    if (!tab || tab === this.activeTab()) return;

    this.imprintId.set('');
    this.activeTab.set(tab);
    this.focusedRune.set(this.selectedRune());
    try {
      this.storage.write(TAB_SETTING, tab);
    } catch {
      // 儲存空間不可用時仍可切換頁籤。
    }

    const uid = this.selectedUid();
    const keepSelection = this.candidates().some((gear) => gear.uid === uid);
    if (!keepSelection && tab !== 'runes') this.selectedUid.set(null);
    if (!this.candidateItems().length || (keepSelection && !this.selectedGear())) {
      this.filter.set(DEFAULT_FILTER);
    }
    this.selectedChoice.set(null);
    this.rerollIndex.set(null);
    this.upgradeChoices.set({});
    this.lastMessage.set(null);
  }

  selectFilter(id: SmithFilter): void {
    if (this.filter() === id) return;
    this.filter.set(id);
  }

  /** 切換檢視時清除尚未提交的選擇。 */
  selectGear(uid: string): void {
    this.imprintId.set('');
    this.selectedChoice.set(null);
    this.rerollIndex.set(null);
    this.upgradeChoices.set({});
    this.selectedUid.set(uid);
    BlacksmithDialogComponent.lastSelection.set(this.character().id, uid);
    this.lastMessage.set(null);
  }

  /** 解析精煉素材的小圖。 */
  itemIcon(itemId: number): string | null {
    const manifest = this.manifestService.manifest();
    return manifest ? resolveManifestItemIconUrl(manifest, itemId) : null;
  }

  /** 裝備清單的完整提示，與角色視窗裝備欄共用同一份建構器。 */
  gearTooltip(gear: GearInstance): QualityTooltipContent {
    return buildGearTooltip(gear, this.character().job, this.manifestService.manifest(),
      (key, args) => this.i18n.t(key, args), this.i18n.locale());
  }


  displayName(gear: GearInstance): string {
    return formatItemDisplayName({
      itemId: gear.itemId,
      refine: gear.refine,
      affixes: gear.affixes as readonly GearAffix[] | undefined,
    }, (key) => this.i18n.translate(key), this.i18n.locale());
  }


  /** 取得裝備中的狀態或欄位翻譯 key。 */
  statusKey(gear: GearInstance): string {
    if (this.isEquipped(gear.uid)) return 'npc.blacksmith.equipped';
    const slot = getEquipmentById(gear.itemId)?.slot;
    return slot ? GEAR_SLOT_KEYS[slot] : '';
  }

  /** 計入新制品質、既有卡片與寶石。 */
  gearScore(gear: GearInstance): number {
    return computeGearInstanceScore(gear, this.character().job);
  }

  /** 顯示目前裝備的品質與實際部位。品質沿用裝備目前的數值。 */
  protected gearMeta(gear: GearInstance): string {
    const translate = (key: string) => this.i18n.translate(key);
    if (this.activeTab() === 'upgrade' || this.activeTab() === 'dismantle' || this.tieredForge()) {
      return gearMetaText(gear, translate, undefined, { hideTier: true });
    }
    const [quality, tier, slot] = gearMetaText(gear, translate).split(' · ');
    return [quality, slot, tier].filter(Boolean).join(' · ');
  }

  /** 顯示玩家選擇後會取得的效果。 */
  forgeAffixText(rule: ReturnType<typeof forgeRuleAt>, choice: ForgeRoll): string {
    const affix = forgeAffixAt(rule, choice);
    const forgeText = formatForgeSkillAffix(affix, (key, args) => this.i18n.t(key, args));
    if (forgeText) return forgeText;
    if (affix.skill) {
      return this.i18n.t('equipment.forge.skillDamage', {
        skill: this.i18n.t(`skill.${localeKeySegment(affix.skill)}.name`), percent: Math.round(affix.value * 100),
      });
    }
    return `+${affix.value} ${affix.stat.toUpperCase()}`;
  }

  isEquipped(uid: string): boolean {
    return Object.values(this.character().equipped).includes(uid);
  }

  readonly rateOf = rateOf;
  readonly baseStatsText = baseStatsText;
  readonly gainRows = gainRows;

  /** 查找精煉礦石名稱。未知的礦石仍以 ID 顯示。 */
  oreName(oreId: number): string {
    const ore = REFINE_ORES.find((entry) => entry.id === oreId);
    return ore ? this.i18n.t(`equipment.${ore.id}.name`) : `#${oreId}`;
  }

  /** 提交一次已支付的升階選擇。 */
  onForgeChoice(level: number): void {
    const gear = this.selectedGear();
    const choice = this.selectedChoice();
    if (!gear || choice === null || this.saving()) return;
    const slot = this.preview()?.forge?.state.rolls.length;
    const stash = settleForgeAffix(this.stash(), gear.uid, level, choice, slot);
    if (!stash) return;
    this.selectedChoice.set(null);
    this.emitStash(stash);
  }

  /** 沿用選取裝備的詞綴格式。升階後的鑄造值已包含應用的倍率。 */
  protected tieredForgeAffixText(affix: GearAffix): string {
    const gear = this.selectedGear();
    const format = gear?.affixPoolRules !== undefined && !readForgeState(gear)
      ? formatSlotGearAffix : formatAffix;
    return format(affix, 1, (key, args) => this.i18n.t(key, args),
      (id) => `skill.${localeKeySegment(id)}.name`);
  }

  /** 依語系顯示同階範圍。上下限的顯示值相同時只列一次。 */
  protected tieredForgeRange(affix: GearAffix, min: number, max: number): string {
    const low = this.tieredForgeAffixText({ ...affix, value: min });
    const high = this.tieredForgeAffixText({ ...affix, value: max });
    return low === high ? low : this.i18n.t('npc.blacksmith.upgrade.range', { min: low, max: high });
  }

  /** 取得同一套鑄造費用所用的礦石名稱。 */
  protected tieredForgeOreName(): string {
    return this.oreName(FORGE_REROLL_ORE);
  }

  /** 顯示剩餘的實際換詞次數。 */
  rerollsLeft(used = 0): number {
    return FORGE_REROLL_LIMIT - used;
  }

  /** 同時檢查材料、卡普拉點數 和換詞剩餘次數。 */
  canPayReroll(quality: ForgeQuality, used = 0): boolean {
    return this.rerollsLeft(used) > 0 && (this.stash().materials[FORGE_REROLL_ORE] ?? 0) > 0 &&
      this.stash().kafra >= this.rerollCost(quality);
  }

  /** 提交鎖定或免費解除鎖定。 */
  onForgeLock(index: number): void {
    const gear = this.selectedGear();
    if (!gear || this.saving()) return;
    const stash = payForgeLock(this.stash(), gear, index);
    if (stash) this.emitStash(stash);
  }

  /** 支付本輪重擲，使候選可在重開後繼續選擇。 */
  onForgeReroll(index: number): void {
    const gear = this.selectedGear();
    if (!gear || this.saving()) return;
    const stash = payForgeReroll(this.stash(), gear, index);
    this.selectedChoice.set(null);
    this.rerollIndex.set(null);
    if (stash) this.emitStash(stash);
  }

  /** 提交已保存的重擲選擇。 */
  onRerollChoice(index: number): void {
    const gear = this.selectedGear();
    const choice = this.selectedChoice();
    if (!gear || choice === null || this.saving()) return;
    const stash = settleForgeReroll(this.stash(), gear.uid, index, choice < 0 ? null : choice);
    this.selectedChoice.set(null);
    if (stash) this.emitStash(stash);
  }

  /** 暫停同一輪畫面的提交，直到父元件接收更新。 */
  private lockSubmission(): void {
    this.saving.set(true);
    queueMicrotask(() => this.saving.set(false));
  }

  /** 通知父元件保存完整庫存。 */
  private emitStash(stash: AccountStash): void {
    this.lockSubmission();
    this.stashChanged.emit({ stash });
  }

  /** 以目前庫存結算精煉，將點數和裝備狀態一起交給廣場保存。 */
  onRefineClick(): void {
    const gear = this.selectedGear();
    if (!gear || !this.preview()?.canRefine || this.saving()) return;
    const outcome = performLocalRefine(this.character(), this.stash(), gear.uid, this.otherCharacters());
    if (!outcome.attempted) return;
    this.lockSubmission();
    this.lastMessage.set({
      ok: outcome.success,
      text: outcome.success
        ? this.i18n.translate('npc.blacksmith.refineSuccess', { n: outcome.newRefine })
        : this.i18n.translate('equipment.forge.refinePreserved'),
    });
    this.refined.emit({ character: outcome.character, stash: outcome.stash, outcome });
  }
}
