import { NgTemplateOutlet } from '@angular/common';
import { displayRows, indexedAffixes } from '../model/affix-display';
import { baseStatsText, gainRows, rateOf } from '../model/refinement-preview';
/**
 * 鐵匠忽克連視窗（#smith / Herrero Hollgrehenn）。
 * 對齊原作 main-B5fPZH1M.js 的 `WU()`：分頁含數量、未選取狀態、物品列（卡槽 ◆◇／狀態／GS）、
 * 選取後的裝備卡、點數費用、+1～+15 精煉階梯、攻防預覽與結果回饋。
 */

import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChildren,
} from '@angular/core';
import { SHOP_ORES, zenyToKafra, type AccountStash, type EquipmentReference, type GearInstance } from '@game/inventory';
import type { Character } from '@game/characters';
import {
  FORGE_MAX_REFINE, FORGE_QUALITIES, FORGE_REROLL_LIMIT, FORGE_REROLL_ORE, forgeCraftState, forgeAffixAt,
  forgeRuleAt, readForgeState, ForgeQuality, type ForgeRoll, REFINE_ORES,
  type Imprint, previewImprints, extractImprints, graftChoices, graftImprint,
  craftWithFp, fpOffers, type FpOffer, BASE_LIMITS, promotionBranches, promoteBase, type BaseProgress,
  formatItemDisplayName, getEquipmentById, getRefineKind,
  type GearAffix, quoteTieredForgeCraft,
  getBlacksmithRefinePreview, 
  settleForgeAffix, payForgeLock, payForgeReroll, settleForgeReroll, isRefinableGear, performLocalRefine,
  type BlacksmithRefineOutcome, FORGE_LOCK_KAFRA_COST, forgeRerollKafraCost, blacksmithDismantleDust, dismantleShardPool, hasDismantleReward,
  blacksmithUpgradeDraft, canDismantleGear, dismantleBlacksmithGear, performBlacksmithUpgrade, canJobEquipItem, type GearUpgradeDraft,
  getSafeRefineLevel,
} from '@game/equipment';
import {
  addRefineStep, BATCH_REFINE_DELAY_MS, defaultRefineTarget, EMPTY_BATCH_REPORT, refineTargets,
  type BatchRefineReport,
} from '../model/batch-refine';
import { formatAffix, formatForgeSkillAffix, gearMetaText } from '@web/ui/item';
import { GearSlotKind } from '@game/items';
import { buildGearTooltip, computeGearInstanceScore } from '@web/ui/inspect-gear';
import { AssetManifestService, resolveManifestItemIconUrl } from '@web/adapters/assets';
import { localeKeySegment, TranslatePipe, TranslateService } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { NpcShopComponent, type WorkshopOreRequest } from '../../npc-shop';
import {
  RoGearIconComponent, DetailFooterComponent, OverlayService, RoButtonDirective,
  RoQualityTooltipDirective, RoTabsComponent, type QualityTooltipContent,
} from '@web/ui/controls';
import { BlacksmithUpgradePanelComponent } from './blacksmith-upgrade-panel.component';
import { compactRange } from './forge-range';
import { BlacksmithRerollBoardComponent, type RerollModel } from './blacksmith-reroll-board.component';
import { BlacksmithForgeBoardComponent } from './blacksmith-forge-board.component';
import { BlacksmithBaseBoardComponent } from './blacksmith-base-board.component';
import { BlacksmithUpgradeResultComponent } from './blacksmith-upgrade-result.component';
import { gearAffixText } from './affix-text';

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
/** 不可用原因對應的翻譯鍵。 */
const BLOCKED = {
  owner: 'npc.blacksmith.blocked.owner',
  unid: 'npc.blacksmith.blocked.unid',
  starter: 'npc.blacksmith.blocked.starter',
  base: 'npc.blacksmith.blocked.base',
  maxQuality: 'npc.blacksmith.blocked.maxQuality',
  noDismantle: 'npc.blacksmith.blocked.noDismantle',
  dismantleQuality: 'npc.blacksmith.blocked.dismantleQuality',
  legacy: 'npc.blacksmith.blocked.legacy',
  slot: 'npc.blacksmith.blocked.slot',
  maxRefine: 'npc.blacksmith.blocked.maxRefine',
  generic: 'npc.blacksmith.blocked.generic',
} as const;

const WORK_TABS = ['refine', 'forge', 'upgrade', 'dismantle'] as const;
/** 每項服務下的實際操作，沿用現有儲存值。 */
type WorkTab = typeof WORK_TABS[number];

const SERVICES = [
  { id: 'refine', operations: ['refine'] },
  { id: 'upgrade', operations: ['upgrade'] },
  { id: 'forge', operations: ['forge'] },
  { id: 'dismantle', operations: ['dismantle'] },
] satisfies { id: WorkTab; operations: WorkTab[] }[];

const DISMANTLE_TAB: WorkTab = 'dismantle';
const UPGRADE_TAB: WorkTab = 'upgrade';
const TAB_SETTING = 'ro-survivors:blacksmith-tab';
const MINE_SETTING = 'ro-survivors:blacksmith-mine';

/** 防具部位篩選的顯示順序。頭中、頭下與飾品不可精煉，因此不列出。 */
const ARMOR_PARTS = [
  GearSlotKind.HeadTop, GearSlotKind.Armor, GearSlotKind.Shield, GearSlotKind.Garment, GearSlotKind.Shoes,
] as const;

/** 進行中的連續精煉。`expected` 是下一步開始前庫存應有的精煉值。 */
interface RefineBatch {
  readonly uid: string;
  readonly goal: number;
  readonly expected: number;
}

const TAB_LABELS: Readonly<Record<WorkTab, string>> = {
  refine: 'npc.blacksmith.refine',
  forge: 'equipment.forge.workshop',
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

/** 記住分解前的升階裝備、草稿與可捲動容器。 */
interface DismantleVisit {
  readonly uid: string;
  readonly filter: SmithFilter;
  readonly part: GearSlotKind | null;
  readonly pickerOpen: boolean;
  readonly choices: Readonly<Record<string, number>>;
  readonly scroll: readonly { readonly selector: string; readonly top: number }[];
}

/** 開啟同一個商人視窗，並暫時保留工坊中的裝備。 */
interface WorkshopShopVisit {
  readonly uid: string;
  readonly name: string;
  readonly tab: 'buy' | 'sell';
  readonly ore?: WorkshopOreRequest;
}

@Component({
  selector: 'ro-blacksmith-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NpcShopComponent, NgTemplateOutlet, RoGearIconComponent, RoButtonDirective, RoQualityTooltipDirective, RoTabsComponent, DetailFooterComponent, TranslatePipe, BlacksmithUpgradePanelComponent, BlacksmithForgeBoardComponent, BlacksmithRerollBoardComponent, BlacksmithBaseBoardComponent, BlacksmithUpgradeResultComponent],
  templateUrl: './blacksmith-dialog.component.html',
  styleUrls: ['../../../../../shared/styles/ro-workshop.css', './blacksmith-bench.css', './blacksmith-dialog.component.css'],
})
/** 以同一個庫存更新提交扣款或選擇已保存的詞條。 */
export class BlacksmithDialogComponent {
  protected readonly indexedAffixes = indexedAffixes;
  readonly limits = BASE_LIMITS;
  readonly branches = promotionBranches;

  /** 只提交目前選取裝備的升階交易，避免重複付款。 */
  promote(gear: GearInstance, branch: NonNullable<BaseProgress['branch']>): void {
    if (this.batch() || this.saving() || gear !== this.selectedGear()) return;
    const next = promoteBase(this.stash(), gear, branch, this.character().id, this.otherCharacters());
    if (!next) return;
    this.baseOpen.set(false);
    this.emitStash(next);
  }

  /** 玩家在精煉未滿時主動開啟基底升階。 */
  readonly baseOpen = signal(false);
  /** 窄畫面是否展開裝備清單。未選取裝備時一律展開。 */
  readonly pickerOpen = signal(false);

  /** 原作 `j$`：依角色記住上次選取的物品。 */
  private static readonly lastSelection = new Map<string, string>();

  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly shopVisit = signal<WorkshopShopVisit | null>(null);
  protected readonly dismantleVisit = signal<DismantleVisit | null>(null);
  protected readonly returnNotice = signal('');
  private readonly manifestService = inject(AssetManifestService);
  private readonly i18n = inject(TranslateService);
  private readonly storage = inject(LOCAL_STORAGE_PORT);

  readonly character = input.required<Character>();
  readonly stash = input.required<AccountStash>();
  readonly otherCharacters = input<readonly EquipmentReference[]>([]);

  readonly refined = output<BlacksmithChangeEvent>();
  readonly closed = output<void>();
  readonly reloadRequested = output<void>();
  readonly stashChanged = output<{ readonly stash: AccountStash }>();

  protected readonly operationLabels = TAB_LABELS;
  readonly activeTab = signal<WorkTab>(this.initialTab());
  readonly service = computed(() => SERVICES.find(group => group.operations.some(id => id === this.activeTab()))!);
  readonly workTabs = computed(() => SERVICES.map(({ id }) => ({
    id, label: this.i18n.t(TAB_LABELS[id]),
    disabled: this.dismantleVisit() !== null && id !== 'dismantle',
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
  readonly rerollCost = forgeRerollKafraCost;
  protected readonly rerollOre = FORGE_REROLL_ORE;
  readonly selectedChoice = signal<number | null>(null);
  readonly upgradeChoices = signal<Readonly<Record<string, number>>>({});
  readonly rerollIndex = signal<number | null>(null);
  readonly saving = signal(false);

  /** 只顯示目前職業可穿戴的裝備。選擇記在本機。 */
  readonly mineOnly = signal(this.initialMine());
  /** 防具分類下選取的部位。`null` 代表全部部位。 */
  readonly part = signal<GearSlotKind | null>(null);
  readonly batch = signal<RefineBatch | null>(null);
  readonly batchReport = signal<BatchRefineReport>(EMPTY_BATCH_REPORT);
  private readonly chosenTarget = signal<{ readonly uid: string; readonly level: number } | null>(null);
  private batchTimer: ReturnType<typeof setTimeout> | undefined;

  /** 載入裝備文字並優先回到尚未選詞的裝備。離開畫面時停止連續精煉。 */
  constructor() {
    const stopWhenHidden = (): void => {
      if (document.hidden) this.stopBatch();
    };
    const stopOnLeave = (): void => this.stopBatch();
    document.addEventListener('visibilitychange', stopWhenHidden);
    window.addEventListener('pagehide', stopOnLeave);
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.batchTimer);
      document.removeEventListener('visibilitychange', stopWhenHidden);
      window.removeEventListener('pagehide', stopOnLeave);
    });
    void this.i18n.preloadDomains(['npc', 'equipment', 'skill', 'attribute', 'card']);
    void this.manifestService.load().catch(() => undefined);
    effect(() => {
      const charId = this.character().id;
      if (this.filterTabs().some((filter) => filter.id === this.filter() && filter.disabled)) {
        this.filter.set(DEFAULT_FILTER);
      }
      if (this.selectedUid() !== null || this.dismantleVisit()) return;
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

  /** 目前分頁可操作的判斷依據。清單與不可用原因共用。 */
  private readonly eligibility = computed(() => {
    const tab = this.activeTab();
    const char = this.character();
    const stash = this.stash();
    const reservedUid = this.dismantleVisit()?.uid;
    const otherEquipped = new Set(this.otherCharacters()
      .filter(({ id }) => id !== char.id)
      .flatMap(({ equipped }) => Object.values(equipped)));
    return (gear: GearInstance): boolean => {
      if (tab === 'upgrade') return !!blacksmithUpgradeDraft(gear, char.id, this.otherCharacters());
      if (tab === 'dismantle') return gear.uid !== reservedUid && hasDismantleReward(gear) && (!gear.owner || gear.owner === char.id);
      if (tab === 'forge' && gear.baseProgress) {
        return !gear.unid && (!gear.owner || gear.owner === char.id) && !otherEquipped.has(gear.uid);
      }
      if (tab === 'forge' && gear.qualityUpgrade) {
        return !gear.unid && (!gear.owner || gear.owner === char.id) && !otherEquipped.has(gear.uid) &&
          !!quoteTieredForgeCraft(gear);
      }
      if (!isRefinableGear(gear, char.id) || otherEquipped.has(gear.uid)) return false;
      if (tab === 'forge') {
        const state = readForgeState(gear);
        return !!(state?.pending || state?.reroll || forgeCraftState(gear)?.rolls.length);
      }
      const preview = getBlacksmithRefinePreview(gear, stash);
      return !!preview && (preview.currentLevel < preview.maxLevel || promotionBranches(gear).length > 0) &&
        !preview.forge?.state.pending && !preview.forge?.state.reroll && !gear.qualityUpgrade?.craft?.pending;
    };
  });

  private sortGear(list: readonly GearInstance[]): GearInstance[] {
    const equippedSet = new Set(Object.values(this.character().equipped));
    return [...list].sort((a, b) => {
      const eqDiff = Number(equippedSet.has(b.uid)) - Number(equippedSet.has(a.uid));
      return eqDiff || (b.refine ?? 0) - (a.refine ?? 0) || (b.quality ?? 0) - (a.quality ?? 0);
    });
  }

  /** 列出可進行這項作業的裝備。材料與卡普拉點數只限制提交。 */
  readonly candidates = computed<readonly GearInstance[]>(() =>
    this.sortGear(this.stash().inventory.filter(this.eligibility())));

  /** 目前分頁不能操作的裝備，列在可用裝備之後並附原因。 */
  readonly blockedGear = computed<readonly GearInstance[]>(() => {
    const ok = this.eligibility();
    const flt = this.filter();
    return this.sortGear(this.stash().inventory.filter(gear => !ok(gear) &&
      (flt === SmithFilter.All || getRefineKind(getEquipmentById(gear.itemId)) === flt) && this.matchesExtra(gear)));
  });

  /** 說明裝備為何不能在目前分頁操作。 */
  blockedReasonKey(gear: GearInstance): string {
    const char = this.character();
    const tab = this.activeTab();
    const def = getEquipmentById(gear.itemId);
    const others = this.otherCharacters();
    if ((gear.owner && gear.owner !== char.id) ||
        others.some(c => c.id !== char.id && Object.values(c.equipped).includes(gear.uid))) return BLOCKED.owner;
    if (gear.unid) return BLOCKED.unid;
    if (def?.starter) return BLOCKED.starter;
    if (tab === 'upgrade') {
      if (gear.baseProgress) return BLOCKED.base;
      if ((gear.quality ?? 0) >= ForgeQuality.Artifact) return BLOCKED.maxQuality;
    } else if (tab === 'dismantle') {
      if (gear.uid === this.dismantleVisit()?.uid) return 'npc.shop.workshopReserved';
      if (gear.mvpOrigin) return BLOCKED.noDismantle;
      return BLOCKED.dismantleQuality;
    } else if (tab === 'forge') {
      if (!gear.baseProgress && !gear.qualityUpgrade) return BLOCKED.legacy;
    } else if (tab === 'refine') {
      if (!isRefinableGear(gear, char.id)) return BLOCKED.slot;
      const preview = getBlacksmithRefinePreview(gear, this.stash());
      if (preview && preview.currentLevel >= preview.maxLevel) return BLOCKED.maxRefine;
    }
    return BLOCKED.generic;
  }

  readonly candidateItems = computed<readonly GearInstance[]>(() => {
    const flt = this.filter();
    return this.candidates().filter((gear) =>
      (flt === SmithFilter.All || getRefineKind(getEquipmentById(gear.itemId)) === flt) && this.matchesExtra(gear));
  });

  /** 防具各部位的可操作件數。件數依目前分頁與職業篩選計算。 */
  readonly partTabs = computed(() => {
    const list = this.candidates().filter(gear =>
      getRefineKind(getEquipmentById(gear.itemId)) === 'armor' && this.matchesJob(gear));
    return ARMOR_PARTS.map(slot => ({
      slot,
      nameKey: GEAR_SLOT_KEYS[slot],
      count: list.filter(gear => getEquipmentById(gear.itemId)?.slot === slot).length,
    }));
  });

  /** 判斷裝備是否通過職業篩選。未開啟篩選時一律通過。 */
  private matchesJob(gear: GearInstance): boolean {
    return !this.mineOnly() || canJobEquipItem(this.character().job, gear.itemId);
  }

  /** 合併職業與防具部位篩選。部位只在防具分類生效。 */
  private matchesExtra(gear: GearInstance): boolean {
    const part = this.filter() === SmithFilter.Armor ? this.part() : null;
    return this.matchesJob(gear) && (part === null || getEquipmentById(gear.itemId)?.slot === part);
  }

  /** 讀取上次的職業篩選選擇。儲存空間不可用時視為關閉。 */
  private initialMine(): boolean {
    try {
      return this.storage.read(MINE_SETTING) === '1';
    } catch {
      return false;
    }
  }

  /** 切換職業篩選。會停止進行中的連續精煉。 */
  setMineOnly(value: boolean): void {
    this.stopBatch();
    this.mineOnly.set(value);
    try {
      this.storage.write(MINE_SETTING, value ? '1' : '0');
    } catch {
      // 儲存空間不可用時篩選仍生效。
    }
  }

  /** 切換防具部位。會停止進行中的連續精煉。 */
  selectPart(part: GearSlotKind | null): void {
    if (this.part() === part) return;
    this.stopBatch();
    this.part.set(part);
  }

  /** 可選的連續精煉目標。 */
  readonly targetOptions = computed(() => {
    const info = this.preview();
    return info ? refineTargets(info.currentLevel, info.maxLevel) : [];
  });

  readonly safeLevel = getSafeRefineLevel();

  /** 目前的目標。玩家選過且仍高於現值時沿用，否則取預設值。 */
  readonly target = computed<number | null>(() => {
    const info = this.preview();
    const uid = this.selectedGear()?.uid;
    if (!info || !uid) return null;
    const chosen = this.chosenTarget();
    if (chosen?.uid === uid && chosen.level > info.currentLevel && chosen.level <= info.maxLevel) return chosen.level;
    return defaultRefineTarget(info.currentLevel, info.maxLevel);
  });

  /** 記住玩家為目前裝備選的目標。 */
  chooseTarget(value: string): void {
    const uid = this.selectedGear()?.uid;
    if (uid && !this.batch()) this.chosenTarget.set(value ? { uid, level: Number(value) } : null);
  }

  /** 開始連續精煉到目標值，並立即執行第一次。 */
  startBatch(): void {
    const gear = this.selectedGear();
    const goal = this.target();
    if (!gear || goal === null || this.batch() || this.saving() || !this.preview()?.canRefine) return;
    this.batchReport.set(EMPTY_BATCH_REPORT);
    this.lastMessage.set(null);
    this.batch.set({ uid: gear.uid, goal, expected: gear.refine ?? 0 });
    this.batchStep();
  }

  /** 停止後續精煉。已提交的結果保留。 */
  stopBatch(messageKey = 'npc.blacksmith.batch.stopped'): void {
    if (!this.batch()) return;
    clearTimeout(this.batchTimer);
    this.batch.set(null);
    this.lastMessage.set({ ok: false, text: this.i18n.translate(messageKey) });
  }

  /** 執行一次連續精煉並排定下一次。條件不符時停止，不扣任何資源。 */
  private batchStep(): void {
    const batch = this.batch();
    if (!batch) return;
    if (this.activeTab() !== 'refine' || this.selectedUid() !== batch.uid) return this.stopBatch();
    const gear = this.stash().inventory.find(entry => entry.uid === batch.uid);
    // 父元件保存失敗或庫存被其他操作改動時，精煉值會與預期不同。
    if (!gear || (gear.refine ?? 0) !== batch.expected) return this.stopBatch('npc.blacksmith.batch.changed');
    // 出現待選詞條的裝備會離開清單，改由庫存查詢停止原因。
    const info = this.preview() ?? getBlacksmithRefinePreview(gear, this.stash());
    if (!info?.canRefine || !this.selectedGear()) return this.stopBatch(this.batchBlockedKey(info));
    const outcome = performLocalRefine(this.character(), this.stash(), batch.uid, this.otherCharacters());
    if (!outcome.attempted) return this.stopBatch('npc.blacksmith.batch.changed');
    this.batchReport.update(report => addRefineStep(report, outcome, info));
    const done = outcome.newRefine >= batch.goal;
    this.batch.set(done ? null : { ...batch, expected: outcome.newRefine });
    this.emitRefine(outcome);
    if (done) {
      this.lastMessage.set({ ok: true, text: this.i18n.translate('npc.blacksmith.batch.reached', { n: batch.goal }) });
    } else {
      this.batchTimer = setTimeout(() => this.batchStep(), BATCH_REFINE_DELAY_MS);
    }
  }

  /** 依目前庫存回傳停止原因的翻譯鍵。 */
  private batchBlockedKey(info: ReturnType<typeof getBlacksmithRefinePreview>): string {
    if (!info) return 'npc.blacksmith.batch.changed';
    if (info.oreOwned < info.oreCount) return 'npc.blacksmith.batch.noOre';
    if (this.stash().kafra < info.kafra) return 'npc.blacksmith.batch.noKafra';
    return 'npc.blacksmith.batch.blocked';
  }

  /** 累計礦石的顯示列。 */
  readonly spentOres = computed(() => Object.entries(this.batchReport().ores)
    .map(([id, count]) => ({ name: this.oreName(Number(id)), count })));


  readonly filterTabs = computed<readonly SmithTab[]>(() => {
    const list = this.stash().inventory;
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
    return gear ? displayRows(previewImprints(this.workshop(), gear), mark => mark.affix) : [];
  });
  readonly grafts = computed(() => {
    const gear = this.selectedGear();
    const mark = this.chosenImprint();
    return gear && mark ? displayRows(graftChoices(this.workshop(), gear, mark), row => row.before) : [];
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
    return gear && this.activeTab() === 'forge' ? displayRows(fpOffers(this.stash(), gear), offer => offer.affix) : [];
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

  /** 精煉已達目前階級上限。 */
  readonly refineFull = computed(() => {
    const info = this.preview();
    return !!info && info.currentLevel >= info.maxLevel;
  });

  /** 精煉已滿時直接改做基底升階，避免顯示無法執行的精煉。未滿時由玩家開啟。 */
  readonly basePromotion = computed(() => {
    const gear = this.selectedGear();
    return this.activeTab() === 'refine' && !!gear && !this.batch() &&
      promotionBranches(gear).length > 0 && (this.refineFull() || this.baseOpen());
  });

  /** 在鑄造頁預覽已升階裝備的逐條重擲與已付費候選。 */
  readonly tieredForge = computed(() => {
    const gear = this.selectedGear();
    const quote = this.activeTab() === 'forge' && gear ? quoteTieredForgeCraft(gear) : undefined;
    return quote && { ...quote, slots: displayRows(quote.slots, slot => slot.affix) };
  });

  /** 傳說與升階裝備共用的鎖定與重擲版面資料。 */
  readonly rerollModel = computed<RerollModel | null>(() => {
    const gear = this.selectedGear();
    if (this.activeTab() !== 'forge' || !gear) return null;
    const t = (key: string, args?: Readonly<Record<string, string | number>>) => this.i18n.t(key, args);
    const craft = this.tieredForge();
    const forge = craft ? undefined : this.preview()?.forge;
    if (!craft && !forge) return null;
    const quality = craft ? craft.quality : forge!.quality;
    const used = craft ? craft.state.used : forge!.state.rerollsUsed;
    const locks: readonly number[] = craft ? craft.state.locks : forge!.state.locks ?? [];
    const rule = forge ? forgeRuleAt(forge.state, this.preview()!.currentLevel) : undefined;
    const slots = craft
      ? craft.slots.map(slot => ({
        index: slot.index, kind: 'affix' as const, tier: slot.affix.tier,
        name: this.tieredForgeAffixText(slot.affix), text: this.tieredForgeAffixText(slot.affix),
        range: this.tieredForgeRange(slot.affix, slot.min, slot.max),
      }))
      : forge!.state.rolls.map((roll, index) => ({
        index, kind: 'affix' as const, name: this.forgeAffixText(rule!, roll), text: this.forgeAffixText(rule!, roll),
      }));
    let choice: RerollModel['choice'];
    if (craft?.pending) {
      choice = {
        legend: t('equipment.forge.reroll'), hint: t('equipment.forge.rerollPaid'),
        options: [
          { id: -1, text: t('equipment.forge.keepOriginal', { affix: this.tieredForgeAffixText(craft.pending.before) }) },
          { id: 0, text: this.tieredForgeAffixText(craft.pending.after) },
        ],
      };
    } else if (forge?.state.reroll) {
      const { reroll } = forge.state;
      choice = {
        legend: t('equipment.forge.reroll'), hint: t('equipment.forge.rerollPaid'),
        options: [
          { id: -1, text: t('equipment.forge.keepOriginal', { affix: this.forgeAffixText(rule!, forge.state.rolls[reroll.index]!) }) },
          ...reroll.choices.map((value, id) => ({ id, text: this.forgeAffixText(rule!, value) })),
        ],
      };
    } else if (forge?.state.pending) {
      const { pending } = forge.state;
      choice = {
        legend: t('equipment.forge.chooseTitle'),
        hint: t(pending.conversion ? 'equipment.forge.conversionChoice' : 'equipment.forge.chooseHint'),
        options: pending.choices.map((value, id) => ({ id, text: this.forgeAffixText(rule!, value) })),
      };
    }
    const shortageKey = choice ? undefined : this.forgeShortage(quality);
    return {
      itemId: gear.itemId, quality: gear.quality ?? 0, name: this.displayName(gear), meta: this.gearMeta(gear),
      quota: t('equipment.forge.craftQuota', { rerolls: this.rerollsLeft(used), locks: locks.length }),
      slots, locks, lockCost: this.lockCost, rerollCost: this.rerollCost(quality), kafra: this.stash().kafra,
      canReroll: this.canPayReroll(quality, used), ore: { name: this.oreName(FORGE_REROLL_ORE), owned: this.stash().materials[FORGE_REROLL_ORE] ?? 0 },
      shortage: shortageKey ? t(shortageKey) : undefined, choice, qualityName: this.qualityName(gear.quality ?? 0),
      ...this.rerollPrimary(craft, forge, choice !== undefined, quality, used ?? 0),
    };
  });

  /** 底部主按鈕：付費重擲，或確認二選一的結果。 */
  private rerollPrimary(
    craft: ReturnType<BlacksmithDialogComponent['tieredForge']>, forge: NonNullable<ReturnType<typeof getBlacksmithRefinePreview>>['forge'],
    choosing: boolean, quality: ForgeQuality, used: number,
  ): Pick<RerollModel, 'primaryLabel' | 'primaryDisabled' | 'primaryAttr'> {
    const t = (key: string, args?: Readonly<Record<string, string | number>>) => this.i18n.t(key, args);
    if (choosing) {
      return {
        primaryLabel: t('equipment.forge.chooseConfirm'), primaryDisabled: this.selectedChoice() === null,
        primaryAttr: forge?.state.pending && !forge.state.reroll ? 'data-forge-confirm' : 'data-confirm-reroll',
      };
    }
    const index = this.rerollIndex();
    const locks: readonly number[] = craft ? craft.state.locks : forge?.state.locks ?? [];
    return {
      primaryLabel: t('npc.blacksmith.rerollBoard.rerollBtn', { count: Math.max(0, (craft ? craft.slots.length : forge?.state.rolls.length ?? 0) - locks.length) }),
      primaryDisabled: index === null || locks.includes(index) || !this.canPayReroll(quality, used),
      primaryAttr: 'data-pay-reroll',
    };
  }

  /** 執行底部主按鈕對應的鑄造動作。 */
  onRerollPrimary(): void {
    if (this.saving()) return;
    const craft = this.tieredForge();
    const forge = craft ? undefined : this.preview()?.forge;
    if (craft?.pending) return this.onRerollChoice(craft.pending.index);
    if (forge?.state.reroll) return this.onRerollChoice(forge.state.reroll.index);
    if (forge?.state.pending) return this.onForgeChoice(forge.state.pending.level);
    const index = this.rerollIndex();
    if (index !== null) this.onForgeReroll(index);
  }

  /** 只為選取的可升階裝備預覽候選。 */
  readonly upgrade = computed(() => {
    const gear = this.selectedGear();
    return this.activeTab() === 'upgrade' && gear
      ? blacksmithUpgradeDraft(gear, this.character().id, this.otherCharacters()) : undefined;
  });

  /** 剛完成的升階報價。切換裝備、分頁或按下繼續後清除。 */
  private readonly paidUpgrade = signal<GearUpgradeDraft<GearInstance> | null>(null);

  /** 只在庫存確實保存新品質後顯示結果，避免保存失敗時誤報成功。 */
  readonly upgradeResult = computed(() => {
    const draft = this.paidUpgrade();
    const gear = draft && this.stash().inventory.find(item => item.uid === draft.gear.uid);
    return draft && gear && gear.quality === draft.quality ? { draft, gear } : null;
  });

  /** 結果畫面顯示的裝備。升到最高品質後已不在候選清單。 */
  readonly upgraded = computed(() => this.activeTab() === 'upgrade' ? this.upgradeResult()?.gear ?? null : null);

  /** 離開結果畫面。裝備已無法再升階時回到選擇狀態，並在窄畫面展開清單。 */
  closeUpgradeResult(): void {
    this.paidUpgrade.set(null);
    this.selectedUid.set(null);
    BlacksmithDialogComponent.lastSelection.delete(this.character().id);
    this.pickerOpen.set(false);
  }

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
    return this.activeTab() === 'dismantle' && !!gear && gear.uid !== this.dismantleVisit()?.uid &&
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
      this.paidUpgrade.set(draft);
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
      message: this.i18n.t(this.dismantleDust(gear) > 0 ? 'npc.blacksmith.upgrade.dismantleConfirm' : 'npc.blacksmith.upgrade.dismantleConfirmShard', {
        name: this.displayName(gear), count: this.dismantleDust(gear),
      }) + (this.dismantleShardAffixes(gear).length ? ' ' + this.i18n.t('npc.blacksmith.upgrade.dismantleShardConfirm') : ''),
      actions: [
        { id: 'dismantle', label: this.i18n.t('npc.blacksmith.upgrade.dismantle'), danger: true },
        { id: 'cancel', label: this.i18n.t('global.close') },
      ],
    });
    if (choice !== 'dismantle' || this.saving() || gear.uid !== this.selectedGear()?.uid || !this.canDismantle()) return;
    const stash = dismantleBlacksmithGear(this.stash(), this.character(), this.otherCharacters(), gear.uid);
    if (stash) this.emitStash(stash);
  }

  /** 分解可能掉出碎片的詞綴文字，依裝備現有詞綴排列。 */
  protected dismantleShardAffixes(gear: GearInstance): string[] {
    const pool = new Set(dismantleShardPool(gear));
    return ((gear.affixes ?? []) as readonly GearAffix[])
      .filter(a => pool.has(a.stat === 'skillLevel' ? 'skillLevel.' + a.skill : a.stat))
      .map(a => this.tieredForgeAffixText(a));
  }

  /** 目前精煉可補充的資源。待選詞或達精煉上限時不提供捷徑。 */
  protected readonly refineSupply = computed(() => {
    const gear = this.selectedGear();
    const quote = this.preview();
    if (!gear || !quote || this.activeTab() !== 'refine' || this.basePromotion() ||
        this.batch() || this.saving() || quote.currentLevel >= quote.maxLevel ||
        quote.forge?.state.pending || quote.forge?.state.reroll || gear.qualityUpgrade?.craft?.pending) return null;
    const missingOre = quote.oreOwned < quote.oreCount;
    const ore = missingOre ? SHOP_ORES.find(({ id }) => id === quote.ore) : undefined;
    return {
      ore: ore && { id: ore.id, count: quote.oreCount, operationCost: quote.kafra },
      dropSource: missingOre && !ore,
      missingKafra: Math.max(0, quote.kafra - this.stash().kafra),
    };
  });

  /** 開啟購買指定礦石或販賣換點數。工坊保持掛載以保留操作狀態。 */
  protected openWorkshopShop(tab: 'sell' | 'buy', ore?: WorkshopOreRequest): void {
    const gear = this.selectedGear();
    if (!gear || this.shopVisit() || this.saving() || this.batch()) return;
    this.shopVisit.set({ uid: gear.uid, name: this.displayName(gear), tab, ore });
  }

  /** 重讀角色與共用庫存，只有原裝備仍可操作時才保留其選取。 */
  protected closeWorkshopShop(): void {
    const visit = this.shopVisit();
    if (!visit) return;
    this.shopVisit.set(null);
    this.refreshWorkshop(visit.uid);
  }

  /** 顯示符合目前精煉礦石的野外掉落條件，保留原工坊位置。 */
  protected showOreSources(): void {
    const quote = this.preview();
    if (!quote || !this.refineSupply()?.dropSource) return;
    void this.upgradeOverlay.openDialog({
      title: this.oreName(quote.ore),
      message: this.i18n.t('npc.shop.concentratedOreSource'),
      actions: [{ id: 'close', label: this.i18n.t('global.close') }],
    });
  }

  /** 暫時切到分解預覽，保留升階草稿並排除原裝備。 */
  protected beginDustVisit(): void {
    const draft = this.upgrade();
    if (!draft || (this.stash().forgeDust ?? 0) >= draft.dust || this.saving()) return;
    const scroll = ['.forge-layout', '.work-gear-list', '.wk-side', '.wk-center'].map((selector) => ({
      selector,
      top: this.host.nativeElement.querySelector<HTMLElement>(selector)?.scrollTop ?? 0,
    }));
    this.dismantleVisit.set({
      uid: draft.gear.uid, filter: this.filter(), part: this.part(),
      pickerOpen: this.pickerOpen(), choices: this.upgradeChoices(), scroll,
    });
    this.activeTab.set(DISMANTLE_TAB);
    this.selectedUid.set(null);
    this.filter.set(DEFAULT_FILTER);
    this.part.set(null);
    this.pickerOpen.set(false);
    this.returnNotice.set('');
    this.focusWorkshop('[data-return-from-dismantle]');
  }

  /** 從分解返回原升階，恢復篩選與草稿並核對即時庫存。 */
  protected endDustVisit(event?: Event): void {
    const visit = this.dismantleVisit();
    if (!visit) return;
    event?.preventDefault();
    this.dismantleVisit.set(null);
    this.activeTab.set(UPGRADE_TAB);
    this.selectedUid.set(visit.uid);
    this.part.set(visit.part);
    this.filter.set(visit.filter);
    this.pickerOpen.set(visit.pickerOpen);
    this.upgradeChoices.set(visit.choices);
    this.refreshWorkshop(visit.uid);
    this.focusWorkshop('[data-supply-dust], [data-upgrade], [data-change-gear]');
    afterNextRender(() => {
      for (const { selector, top } of visit.scroll) {
        const element = this.host.nativeElement.querySelector<HTMLElement>(selector);
        if (element) element.scrollTop = top;
      }
    }, { injector: this.injector });
  }

  /** 重新取得共用狀態。選取失效時展開清單並提示玩家。 */
  private refreshWorkshop(uid: string): void {
    this.reloadRequested.emit();
    afterNextRender(() => {
      if (this.selectedGear()?.uid === uid) return;
      this.selectedUid.set(null);
      BlacksmithDialogComponent.lastSelection.delete(this.character().id);
      this.upgradeChoices.set({});
      this.pickerOpen.set(true);
      this.returnNotice.set(this.i18n.t('npc.shop.workshopGearUnavailable'));
    }, { injector: this.injector });
  }

  /** 等待分解或升階畫面完成切換，將焦點移到可操作的控制項。 */
  private focusWorkshop(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true }),
      { injector: this.injector });
  }

  /** 只在底部提示描述精煉或合成所缺的資源時標紅。 */
  protected footerHasShortage(): boolean {
    const stash = this.stash();
    const upgrade = this.upgrade();
    if (upgrade) return stash.kafra < upgrade.kafra || (stash.forgeDust ?? 0) < upgrade.dust;
    const quote = this.activeTab() === 'refine' ? this.preview() : null;
    return !!quote && (stash.kafra < quote.kafra || quote.oreOwned < quote.oreCount);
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

  /** 切換作業並保留仍可操作的裝備。 */
  selectTab(id: string): void {
    const tab = WORK_TABS.find((entry) => entry === id);
    if (!tab || tab === this.activeTab() || this.dismantleVisit()) return;
    this.returnNotice.set('');

    this.stopBatch();
    this.batchReport.set(EMPTY_BATCH_REPORT);
    this.imprintId.set('');
    this.activeTab.set(tab);
    try {
      this.storage.write(TAB_SETTING, tab);
    } catch {
      // 儲存空間不可用時仍可切換頁籤。
    }

    const uid = this.selectedUid();
    const keepSelection = this.candidates().some((gear) => gear.uid === uid);
    if (!keepSelection) this.selectedUid.set(null);
    if (!this.candidateItems().length || (keepSelection && !this.selectedGear())) {
      this.filter.set(DEFAULT_FILTER);
    }
    this.selectedChoice.set(null);
    this.rerollIndex.set(null);
    this.upgradeChoices.set({});
    this.leaveSubview();
    this.lastMessage.set(null);
  }

  /** 切換裝備或分頁時離開基底升階與升階結果，並收合窄畫面的清單。 */
  private leaveSubview(): void {
    this.baseOpen.set(false);
    this.pickerOpen.set(false);
    this.paidUpgrade.set(null);
  }

  selectFilter(id: SmithFilter): void {
    if (this.filter() === id) return;
    this.stopBatch();
    this.part.set(null);
    this.filter.set(id);
  }

  /** 切換檢視時清除尚未提交的選擇。 */
  selectGear(uid: string): void {
    if (uid !== this.selectedUid()) {
      this.stopBatch();
      this.batchReport.set(EMPTY_BATCH_REPORT);
    } else if (this.batch()) {
      return;
    }
    this.imprintId.set('');
    this.selectedChoice.set(null);
    this.rerollIndex.set(null);
    this.upgradeChoices.set({});
    this.leaveSubview();
    this.selectedUid.set(uid);
    if (!this.dismantleVisit()) BlacksmithDialogComponent.lastSelection.set(this.character().id, uid);
    this.lastMessage.set(null);
    this.returnNotice.set('');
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


  /** 去掉精煉等級前綴的裝備名稱，供精煉預覽卡使用。 */
  protected plainName(gear: GearInstance): string {
    return this.displayName(gear).replace(/^\+\d+\s*/, '');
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

  /** 窄畫面裝備列的摘要，列出品質、基礎階級與裝備分數。 */
  protected pickMeta(gear: GearInstance): string {
    return [this.gearMeta(gear).split(' · ')[0], gear.baseProgress ? `T${gear.baseProgress.tier}` : '', `GS ${this.gearScore(gear)}`]
      .filter(Boolean).join(' · ');
  }

  /** 顯示目前裝備的品質與實際部位。品質沿用裝備目前的數值。 */
  protected gearMeta(gear: GearInstance): string {
    const translate = (key: string) => this.i18n.translate(key);
    if (this.activeTab() === 'upgrade' || this.activeTab() === 'dismantle' || this.basePromotion() || this.tieredForge()) {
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
    if (gear) return gearAffixText(gear, affix, this.i18n);
    return formatAffix(affix, 1, (key, args) => this.i18n.t(key, args), (id) => `skill.${localeKeySegment(id)}.name`);
  }

  /** 依語系顯示同階範圍。上下限的顯示值相同時只列一次。 */
  protected tieredForgeRange(affix: GearAffix, min: number, max: number): string {
    const low = this.tieredForgeAffixText({ ...affix, value: min });
    const high = this.tieredForgeAffixText({ ...affix, value: max });
    return compactRange(low, high, (min, max) => this.i18n.t('npc.blacksmith.upgrade.range', { min, max }));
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
    if (!gear || !this.preview()?.canRefine || this.saving() || this.batch()) return;
    const outcome = performLocalRefine(this.character(), this.stash(), gear.uid, this.otherCharacters());
    if (!outcome.attempted) return;
    this.batchReport.set(EMPTY_BATCH_REPORT);
    this.emitRefine(outcome);
    this.lastMessage.set({
      ok: outcome.success,
      text: outcome.success
        ? this.i18n.translate('npc.blacksmith.refineSuccess', { n: outcome.newRefine })
        : this.i18n.translate('equipment.forge.refinePreserved'),
    });
  }

  /** 將一次精煉的角色與庫存交給廣場保存。 */
  private emitRefine(outcome: BlacksmithRefineOutcome): void {
    this.lockSubmission();
    this.refined.emit({ character: outcome.character, stash: outcome.stash, outcome });
  }
}
