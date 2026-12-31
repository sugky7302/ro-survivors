import { RoItemIconDirective } from '@web/ui/controls';
import { FIELD_MINIS, FIELD_MVP_SEC } from '@game/stages';
import { SpecialRegionComponent } from '../../special-dungeons';
import { FestivalOfferingsComponent } from '../../festival';
import type { AccountStash, CosmeticCollection } from '@game/inventory';
import { SPECIAL_DUNGEONS, getFestivalBalances } from '@game/stages';
import { HuntSourcesComponent } from './hunt-sources.component';
import { stageCardTooltip } from './stage-card-tooltip';
import { AdventureGoalComponent } from './adventure-goal.component';
import { goalProgress, listEntryGoals, sameGoal, type AdventureGoal, type GoalAccount } from '@game/stages';
import { AdventureGoalRepository } from '@web/adapters/adventure-goals';
import { DOCUMENT } from '@angular/common';
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  linkedSignal,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { validTalentLoadout, type Character } from '@game/characters';
import {
  huntPool, type WorldEntry, clearTier3Modifiers, DEFAULT_DIFFICULTY, TIER3_MODIFIER_MIN_STAGE_TIER, type DifficultyConfig,
  listStages, getSpecialStageById, TOWER_BLOCKS, FESTIVAL_RECOMMENDED_LEVEL, getStageEncounters, type StageDefinition,
  listWorldEntries, evaluateWorldEntry, isFestivalActive, WorldEntryMode, EntryLock,
  type StageUnlockStatus, applySkipStageStory, canSkipStageStory,
} from '@game/stages';
import {
  getCardArtworkId, getCardArtworkPath, getCardById, getExpandedCardById, isExpandedCard,
} from '@game/items';
import { getEquipmentById } from '@game/equipment';
import { isJobId, type JobId } from '@game/jobs';
import { buildGearTooltip } from '@web/ui/inspect-gear';
import { RoQualityTooltipDirective, type QualityTooltipContent } from '@web/ui/controls';
import {
  ELEMENT_LABEL_KEYS, RACE_LABEL_KEYS, SIZE_LABEL_KEYS, getMonster, getMonsterAttributes,
  getOriginalElementResistance, getOriginalElementWeaknesses, getOriginalMonsterAttributes,
} from '@game/monsters';
import { stageTranslationKey } from '@web/ui/stage';
import { DifficultyRepository } from '@web/adapters/difficulty';
import { DifficultyCardsComponent, DifficultyOptionsComponent } from '../../difficulty';
import { ExpandedContentSetting } from '@web/adapters/settings';
import { AssetManifestService, resolveAssetUrl, resolveStageBannerUrl } from '@web/adapters/assets';
import { formatLocale, TranslatePipe, TranslateService } from '@web/adapters/locale';
import {
  RoGearIconComponent, RoButtonDirective, layoutRoTooltip, RoExpeditionWindowComponent,
  RoSpritePreviewComponent, RoTabsComponent,
} from '@web/ui/controls';
import { StagesSeenRepository } from '@web/adapters/stages-seen';

import { WorldNavigation, entryStateKey, groupLandmarks, type Destination } from '../model/world-navigation';
import { WorldMapComponent } from './world-map.component';

/** 表示一項會影響目前入口的條件或供玩家參考的關卡資訊。 */
interface StageRequirement {
  readonly key: string;
  readonly values?: Record<string, string | number>;
  readonly met: boolean;
  readonly blocks: boolean;
  readonly previous?: StageDefinition;
}

/** 遠征確認後交給廣場的開局選擇。 */
export interface StageLaunchEvent {
  readonly roomFloor?: number;
  readonly useIncense?: boolean;
  readonly stageId: string;
  readonly isStory: boolean;
  readonly difficulty: DifficultyConfig;
}

/** 請廣場確認跨角色跳過劇情的資格。 */
export interface StageStorySkippedEvent {
  readonly storyId: string;
  readonly character: Character;
}

/** 同一張關卡卡片可有獨立的狩獵與劇情入口。 */
interface StageRowVm {
  readonly canStartStory: boolean;
  readonly index: number;
  readonly stage: StageDefinition;
  readonly unlock: StageUnlockStatus;
  readonly isNew: boolean;
}

/** 目前提示的怪物圖示及觸控點選狀態。 */
interface MonsterTooltip {
  readonly id: string;
  readonly anchor: HTMLElement;
  readonly pinned: boolean;
}

/** 遠征掉落預覽是物品目錄。實際品質在戰鬥掉落時決定。 */
type StageLootEntry = {
  readonly key: number;
  readonly name: string;
} & ({ readonly card: false } | { readonly card: true; readonly icon: string });

/** 依怪物編號列出裝備與卡片的掉落預覽。 */
function stageLoot(entry: WorldEntry, id: string, expandedContent: boolean): readonly StageLootEntry[] {
  if (entry.mode === WorldEntryMode.Story) return [];
  const pool = entry.mode === WorldEntryMode.Hunt ? huntPool(entry.entryId, id, expandedContent) : undefined;
  const encounter = getStageEncounters(expandedContent)[id];
  const equipment = (pool?.equipment.map(item => item.id) ?? encounter?.gear ?? []).flatMap<StageLootEntry>((itemId) => {
    const gear = getEquipmentById(itemId);
    return gear ? [{ key: gear.id, name: gear.englishName ?? gear.name, card: false }] : [];
  });
  const cardId = pool ? pool.cardId : encounter?.card;
  const card = cardId
    ? (getCardById(cardId) ?? (expandedContent ? getExpandedCardById(cardId) : undefined))
    : undefined;
  return card
    ? [
        ...equipment,
        {
          key: card.id,
          icon: isExpandedCard(card.id)
            ? `../${getCardArtworkPath(card.id)}`
            : `cards/${getCardArtworkId(card.id)}.png`,
          name: card.englishName ?? card.name,
          card: true,
        },
      ]
    : equipment;
}

/** 顯示遠征關卡與怪物提示，並確認出發難度。 */
@Component({
  selector: 'ro-stage-select-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoItemIconDirective, SpecialRegionComponent, FestivalOfferingsComponent, HuntSourcesComponent, AdventureGoalComponent, WorldMapComponent, RoGearIconComponent, RoQualityTooltipDirective, RoExpeditionWindowComponent, RoSpritePreviewComponent, RoButtonDirective, DifficultyCardsComponent, DifficultyOptionsComponent, RoTabsComponent, TranslatePipe],
  templateUrl: './stage-select-dialog.component.html',
  styleUrl: './stage-select-dialog.component.css',
})
export class StageSelectDialogComponent {
  private readonly diffRepo = inject(DifficultyRepository);
  private readonly seenRepo = inject(StagesSeenRepository);
  private readonly goalRepo = inject(AdventureGoalRepository);
  /** 各入口追蹤的目標與計算進度用的帳號資料，開窗與庫存變動時重讀。 */
  protected readonly trackedGoals = signal<Readonly<Record<string, AdventureGoal>>>(this.goalRepo.readAll());
  protected readonly goalAccount = computed<GoalAccount>(() => {
    this.stash(); this.cosmetics();
    return this.goalRepo.account();
  });
  /** 世界地圖用的簡短進度文字，只含已追蹤的入口。 */
  protected readonly goalBadges = computed(() => {
    const account = this.goalAccount();
    const expanded = this.expandedContent.enabled();
    const badges = new Map<string, string>();
    for (const row of this.destinations()) {
      const goal = this.trackedGoals()[row.entry.entryId];
      if (!goal) continue;
      const candidate = listEntryGoals(row.entry, expanded).find(item => sameGoal(item.goal, goal));
      const progress = candidate && goalProgress(candidate, account);
      if (progress) badges.set(row.entry.entryId, progress.done ? '★ ✓' : progress.target > 1 ? `★ ${progress.current}/${progress.target}` : '★');
    }
    return badges;
  });

  /** 設定或取消目前入口的追蹤目標。 */
  protected setGoal(goal: AdventureGoal | null): void {
    this.trackedGoals.set(this.goalRepo.set(this.current().entry.entryId, goal));
  }

  readonly character = input.required<Character>();
  readonly loadoutChanged = output<Character>();
  readonly launchNotice = input<string | null>(null);
  readonly noticeDismissed = output<void>();
  protected readonly lootQuery = signal('');
  protected readonly loadouts = computed(() => {
    const hero = this.character();
    return hero.talentLoadouts?.filter(item => validTalentLoadout(hero, item)) ?? [];
  });

  /** 將遠征選擇同步到角色的出征配置，保留核心、放逐與編輯中的配點。 */
  protected chooseLoadout(name: string): void {
    const hero = this.character();
    if (name && !this.loadouts().some(item => item.name === name)) return;
    const { core = null, banished = [] } = hero.expedition ?? {};
    this.loadoutChanged.emit({ ...hero, expedition: { core, banished, ...(name && { talentLoadout: name }) } });
  }

  readonly claimed = input(false);
  readonly stash = input<AccountStash>();
  readonly cosmetics = input<CosmeticCollection>({ owned: [], worn: {} });
  readonly offeringsChanged = output<{ stash: AccountStash; cosmetics?: CosmeticCollection }>();
  protected readonly incense = signal(false);
  /** 由目前節慶和倉庫取得可在入場時使用的祭品。 */
  protected readonly festivalSupply = computed(() => {
    const stash = this.stash();
    const { entry } = this.current();
    return stash && entry.mode === WorldEntryMode.Festival ? {
      label: entry.stageId === 'snow_festival' ? 'stage.xmas.stockingItem' : 'festival.event.incense',
      count: getFestivalBalances(stash, entry.stageId).incense,
    } : null;
  });
  protected readonly special = computed(() => SPECIAL_DUNGEONS.find(zone => zone.stageId === this.current().entry.stageId));

  /** 只允許出發到地圖目前的特殊區域，點香在確認進場時才扣庫存。 */
  protected departRegion(): void {
    const { entry, status } = this.current();
    const festival = entry.mode === WorldEntryMode.Festival;
    if (!status.canEnter || (!this.special() && !festival)) return;
    const stash = this.stash();
    const useIncense = festival && this.incense() && !!stash && getFestivalBalances(stash, entry.stageId).incense > 0;
    this.launched.emit({ stageId: entry.stageId, isStory: false, difficulty: this.diffRepo.load(true), useIncense });
  }

  readonly towerAvailable = input(true);
  readonly towerEligible = input(false);
  readonly initialStageId = input<string | null>(null);
  protected readonly firstTowerStage = TOWER_BLOCKS[0];
  readonly gearScore = input<number>(0);
  readonly otherCharacters = input<readonly Pick<Character, 'id' | 'stagesCleared' | 'promotion' | 'glastRescued'>[]>([]);

  readonly launched = output<StageLaunchEvent>();
  readonly storySkipped = output<StageStorySkippedEvent>();
  readonly closed = output<void>();

  readonly serviceRequested = output<string>();
  protected readonly listOpen = signal(false);
  private readonly navigation = inject(WorldNavigation);
  private readonly selectedEntryId = linkedSignal(() => {
    const stageId = this.initialStageId();
    const hinted = stageId
      ? listWorldEntries(this.expandedContent.enabled()).find(entry => entry.stageId === stageId && entry.mode === WorldEntryMode.Hunt)
      : undefined;
    return hinted?.entryId ?? this.navigation.lastEntry.get(this.character().id);
  });
  private readonly list = viewChild<ElementRef<HTMLElement>>('list');
  protected readonly expandedContent = inject(ExpandedContentSetting);
  readonly seenStages = signal<readonly string[]>([]);
  readonly difficulty = signal<DifficultyConfig>({ ...DEFAULT_DIFFICULTY, pace: 1, bank: 0, easy: 0 });
  protected readonly festivalLevel = `${FESTIVAL_RECOMMENDED_LEVEL}+`;
  /** 目前顯示的怪物提示。 */
  protected readonly monsterTooltip = signal<MonsterTooltip | null>(null);
  /** 怪物提示容器，繪製後用於定位。 */
  private readonly tooltipPanel = viewChild<ElementRef<HTMLElement>>('monsterTooltipPanel');
  /** 提示移動到錨點與浮層之間時的關閉計時。 */
  private tooltipCloseTimer: ReturnType<typeof setTimeout> | undefined;
  /** 目前承接滑鼠停留的怪物圖示或提示。 */
  private hoveredTooltipElement: HTMLElement | null = null;
  /** 用來監聽提示外點擊和視窗移動的文件。 */
  private readonly document = inject(DOCUMENT);
  /** 選關視窗卸載時清理事件和計時。 */
  private readonly destroyRef = inject(DestroyRef);
  private readonly detail = viewChild<ElementRef<HTMLElement>>('detail');
  private readonly difficultyContext = viewChild<ElementRef<HTMLElement>>('difficultyContext');
  private readonly assets = inject(AssetManifestService);
  private readonly i18n = inject(TranslateService);

  /** 載入選關設定，並同步難度視窗與怪物提示。 */
  constructor() {
    this.difficulty.set(this.diffRepo.load(true));
    // 換到別的入口就回到關卡資訊，難度要重新確認。
    const entryId = computed(() => this.current().entry.entryId);
    effect(() => {
      entryId();
      untracked(() => this.choosingDifficulty.set(false));
    });
    effect(() => {
      const charId = this.character().id;
      this.seenStages.set(this.seenRepo.readSeen(charId));
    });
    afterRenderEffect(() => {
      if (this.listOpen()) {
        this.current();
        this.list()?.nativeElement.querySelector<HTMLElement>('[aria-current="true"]')
          ?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      }
    });
    afterRenderEffect(() => {
      const context = this.difficultyContext()?.nativeElement;
      if (!context) return;
      context.focus({ preventScroll: true });
      context.scrollIntoView?.({ block: 'start', inline: 'nearest' });
    });
    afterRenderEffect(() => {
      this.selectedMonster();
      this.layoutMonsterTooltip();
    });
    const controller = new AbortController();
    this.destroyRef.onDestroy(() => {
      controller.abort();
      clearTimeout(this.tooltipCloseTimer);
    });
    const { signal } = controller;
    const view = this.document.defaultView;
    this.document.addEventListener('keydown', this.onTooltipEscape, { capture: true, signal });
    this.document.addEventListener('pointerdown', this.onTooltipOutside, { capture: true, signal });
    this.document.addEventListener('scroll', this.layoutMonsterTooltip, { capture: true, signal });
    view?.addEventListener('resize', this.layoutMonsterTooltip, { signal });
    view?.visualViewport?.addEventListener('resize', this.layoutMonsterTooltip, { signal });
    view?.visualViewport?.addEventListener('scroll', this.layoutMonsterTooltip, { signal });
  }

  protected readonly stageText = stageTranslationKey;

  protected readonly destinations = computed<readonly Destination[]>(() => {
    const progress = { ...this.character(), gearScore: this.gearScore() };
    return listWorldEntries(this.expandedContent.enabled())
      .filter(entry => entry.mode !== WorldEntryMode.Tower || this.towerAvailable())
      .filter(entry => entry.mode !== WorldEntryMode.Festival || isFestivalActive())
      .map(entry => ({
        entry, status: evaluateWorldEntry(progress, entry),
        levels: entry.stageId === 'louyang' ? this.festivalLevel : entry.gate?.levels,
      }));
  });

  protected readonly current = computed(() => this.destinations().find(item =>
    item.entry.entryId === this.selectedEntryId()) ?? this.destinations()[0]);
  protected readonly worlds = computed(() => [...new Set(this.destinations().map(item => item.entry.worldId))]);
  /** 世界與瀏覽方式是兩組獨立頁籤，切換時共用目前入口。 */
  protected readonly worldTabs = computed(() => this.worlds().map(id => ({
    id, label: this.i18n.t('stage.world.' + id),
  })));
  protected readonly viewTabs = computed(() => [
    { id: 'map', label: this.i18n.t('stage.world.map') },
    { id: 'list', label: this.i18n.t('stage.world.list') },
  ]);
  protected readonly places = computed(() => groupLandmarks(this.destinations(), this.current().entry));
  protected readonly floors = computed(() => this.places().find(place =>
    place.selected.entry.locationId === this.current().entry.locationId)!.floors);
  protected readonly services = computed(() => this.places().flatMap(place => place.floors)
    .filter(item => !item.entry.gate));
  protected readonly service = computed(() => {
    const mode = this.current().entry.mode;
    if (mode === WorldEntryMode.Tower) return 'tower';
    if (mode === WorldEntryMode.Arena) return 'special';
    return mode === WorldEntryMode.Festival ? 'festival' : null;
  });

  readonly stageRows = computed<readonly StageRowVm[]>(() => {
    const seen = new Set(this.seenStages());
    const entries = new Map(this.destinations().map(item => [item.entry.stageId, item]));
    return listStages(this.expandedContent.enabled()).flatMap((stage, index) => {
      const target = entries.get(stage.id);
      if (!target || target.entry.worldId !== this.current().entry.worldId) return [];
      const unlock = target.status;
      const canStartStory = stage.story
        ? entries.get(stage.story)?.status.canEnter === true
        : !!stage.storyOnly && unlock.canEnter;
      const isNew = unlock.unlocked && stage.id !== 'prontera' && !seen.has(stage.id);
      return [{ index, stage: target.entry.gate ?? stage, unlock, canStartStory, isNew }];
    });
  });

  readonly selectedRow = computed<StageRowVm | null>(
    () => {
      const { entry, status } = this.current();
      const row = this.stageRows().find(({ stage }) => stage.id === entry.gate?.id);
      if (entry.stageId === 'glast_rescue' && entry.gate && row) {
        return { ...row, stage: entry.gate, unlock: status, canStartStory: status.canEnter };
      }
      return row ?? null;
    },
  );

  /** 直接使用目前入口的資格結果，將已不阻擋入場的舊條件留在關卡資訊。 */
  protected readonly requirements = computed(() => {
    const row = this.selectedRow();
    const { entry, status } = this.current();
    const checks: StageRequirement[] = [];
    if (!row) return { missing: checks, information: checks };
    /** 依正式缺項標示是否阻擋入場。 */
    const add = (lock: EntryLock, key: string, met: boolean, values?: StageRequirement['values'],
      previous?: StageDefinition) => {
      checks.push({ key: 'stage.selector.' + key, values, met, previous, blocks: status.missing.includes(lock) });
    };
    const stage = row.stage;
    const character = this.character();
    const level = status.levelMin ?? entry.baseLevelMin;
    if (level) add(EntryLock.BaseLevel, 'baseLvNYouHaveLv', status.levelOk !== false, { n: level, lv: character.level });
    const previous = status.needMvpStage;
    if (previous) {
      const clear = !!stage.requirePrerequisiteClear;
      add(clear ? EntryLock.Clear : EntryLock.Mvp, clear ? 'clearPrerequisite' : 'defeatMvp', status.mvpOk,
        clear ? { stage: this.i18n.t(previous.name) } : { mvp: this.monsterName(previous.mvp.id) },
        !status.mvpOk && (!previous.expanded || this.expandedContent.enabled()) ? previous : undefined);
    }
    if (stage.gsMin) add(EntryLock.GearScore, 'gearscoreMinYouHaveGs', status.gsOk, { min: stage.gsMin, gs: this.gearScore() });
    if (stage.requiresPromotion) add(EntryLock.Milestone, 'requiresPromotion', status.promotionOk === true);
    if (stage.jobLvMin) add(EntryLock.JobLevel, 'jobLvNYouHaveLv', status.jobOk, { n: stage.jobLvMin, lv: character.jobLevel });
    if (stage.story && stage.id !== 'glast_heim' && entry.mode !== WorldEntryMode.Story)
      add(EntryLock.Story, 'clearTheStory', !!status.storyOk);
    if (status.closed) add(EntryLock.Closed, 'closed', false);
    return { missing: checks.filter(check => check.blocks), information: checks.filter(check => !check.blocks) };
  });

  readonly canSkipStory = computed(() => {
    const row = this.selectedRow();
    if (!row?.canStartStory) return false;
    if (row.stage.id === 'glast_heim' && this.current().entry.stageId !== 'glast_rescue') return false;
    return canSkipStageStory(row.stage.story ?? (row.stage.storyOnly ? row.stage.id : undefined), this.character(), this.otherCharacters());
  });

  readonly canStartNormal = computed(() => {
    const row = this.selectedRow();
    if (!row) return false;
    return this.current().entry.mode === WorldEntryMode.Hunt && !!row.stage.map && row.unlock.canEnter && !row.stage.storyOnly;
  });

  /** 依清單順序找出對應關卡，再以穩定的關卡 ID 選取入口。 */
  selectStage(index: number): void {
    const row = this.stageRows().find((entry) => entry.index === index);
    if (!row) return;
    this.selectById(row.stage.id);
  }

  /** 從清單或前置條件連結選取目前可顯示的入口。 */
  protected selectById(stageId: string): void {
    const target = this.destinations().find(item => item.entry.stageId === stageId);
    if (target) this.choose(target);
  }

  /** 每個世界保留上次選取的樓層。若已停用該地點，改用第一個可見入口。 */
  protected switchWorld(world: string): void {
    if (world === this.current().entry.worldId) return;
    const id = this.navigation.lastEntry.get(this.character().id + '/' + world);
    const items = this.destinations().filter(item => item.entry.worldId === world);
    this.choose(items.find(item => item.entry.entryId === id) ?? items[0]);
  }

  /** 共用選取流程，切換入口時收起上一區的怪物提示。 */
  protected choose(target: Destination): void {
    if (this.current().entry.entryId !== target.entry.entryId) this.incense.set(false);
    if (target.entry.mode !== WorldEntryMode.Hunt) this.lootQuery.set('');
    const { entry } = target;
    const id = this.character().id;
    this.navigation.lastEntry.set(id, entry.entryId);
    this.navigation.lastEntry.set(id + '/' + entry.worldId, entry.entryId);
    this.selectedEntryId.set(entry.entryId);
    const row = this.selectedRow();
    this.closeMonsterTooltip();
    const scroll = this.detail()?.nativeElement.parentElement;
    if (scroll) {
      scroll.scrollTop = 0;
      if (scroll.parentElement) scroll.parentElement.scrollTop = 0;
    }
    if (row?.unlock.unlocked) {
      this.seenStages.set(this.seenRepo.markSeen(this.character().id, row.stage.id));
    }
  }

  /** 切換地圖或清單，並在清單中維持目前入口可見。 */
  protected switchView(view: string): void {
    this.listOpen.set(view === 'list');
    this.closeMonsterTooltip();
  }

  /** 保留既有橫幅與擴充素材的路徑對照。 */
  bannerUrl(stageId: string): string {
    return resolveStageBannerUrl(stageId, this.assets.base());
  }

  /** 橫幅載入失敗時仍保留標題和入場操作。 */
  onBannerError(event: Event): void {
    const img = event.target as HTMLImageElement | null;
    if (img) img.style.display = 'none';
  }

  protected readonly hunt = computed(() => this.current().entry.mode === WorldEntryMode.Hunt);
  protected readonly encounter = computed(() => {
    const { entry } = this.current();
    return entry.mode === WorldEntryMode.Story && entry.stageId !== entry.gate?.id
      ? getSpecialStageById(entry.stageId) : entry.gate;
  });

  protected readonly bosses = computed(() => {
    const stage = this.encounter();
    if (!stage?.mvp) return [];
    if (this.current().entry.stageId === 'prontera') {
      return [
        ...FIELD_MINIS.map(boss => ({ ...boss, mvp: false })),
        { ...stage.mvp, t: FIELD_MVP_SEC, mvp: true },
      ];
    }
    return [
      ...stage.minis.map((boss) => ({ ...boss, mvp: false })),
      { ...stage.mvp, t: stage.mvp.t ?? stage.runLength, mvp: true },
    ];
  });

  protected readonly bossLoot = computed(() => {
    const expanded = this.expandedContent.enabled();
    const drops = this.bosses().flatMap(({ id }) => stageLoot(this.current().entry, id, expanded));
    const unique = [...new Map(drops.map((drop) => [drop.key, drop])).values()];
    return unique.map((drop) => ({ ...drop, tooltip: this.lootTooltip(drop) }));
  });

  /** 頭目掉落預覽的提示。實際品質在掉落時才決定，所以裝備以基礎資料呈現。 */
  private lootTooltip(drop: StageLootEntry): QualityTooltipContent {
    const t = (key: string, args?: Record<string, string | number>) => this.i18n.t(key, args);
    if (!drop.card) {
      const { job, promotion } = this.character();
      const jobId: JobId = promotion ?? (isJobId(job) ? job : 'swordsman');
      return buildGearTooltip({ uid: 'preview-' + drop.key, itemId: drop.key, cards: [] },
        jobId, this.assets.manifest(), t, this.i18n.locale());
    }
    return stageCardTooltip(drop.key, t(drop.name), this.i18n);
  }

  /** 依目前的關卡與語系準備怪物提示內容。 */
  protected readonly selectedMonster = computed(() => {
    const id = this.monsterTooltip()?.id;
    if (!id) return null;
    const definition = this.monsterDefinition(id);
    const attrs = this.selectedRow()?.stage.expanded
      ? getMonsterAttributes(id)
      : getOriginalMonsterAttributes(id);
    const weaknesses = attrs ? getOriginalElementWeaknesses(attrs.element) : [];
    const resistance = attrs ? getOriginalElementResistance(attrs.element) : null;
    const t = (key: string) => this.i18n.translate(key);
    const tags: string[] = [];
    if (attrs) {
      tags.push(`${t('stage.selector.race')}: ${t(RACE_LABEL_KEYS[attrs.race])}`);
      tags.push(`${t('stage.selector.element')}: ${t(ELEMENT_LABEL_KEYS[attrs.element])}`);
      tags.push(`${t('stage.selector.size')}: ${t(SIZE_LABEL_KEYS[attrs.size])}`);
      if (weaknesses.length > 0) {
        tags.push(`${t('stage.selector.weakTo')}: ${weaknesses.map((el) => t(ELEMENT_LABEL_KEYS[el])).join(', ')}`);
      }
      if (resistance) {
        tags.push(`${t('stage.selector.resists')}: ${t(ELEMENT_LABEL_KEYS[resistance])}`);
      }
    }
    if (definition) {
      if ('ranged' in definition && definition.ranged) {
        tags.push(t('stage.selector.ranged'));
      }
      if ('speed' in definition && !definition.speed) {
        tags.push(t('stage.selector.doesNotMove'));
      }
    }
    return { id, definition, tags, locale: formatLocale(this.i18n.locale(), 'interface'), loot: stageLoot(this.current().entry, id, this.expandedContent.enabled()) };
  });

  /** 滑鼠進入怪物圖示時顯示提示，觸控改由點選開啟。 */
  protected hoverMonster(event: PointerEvent, id: string): void {
    if (event.pointerType === 'touch') return;
    // 浮層關閉時瀏覽器會重新派送 pointerenter，只在游標移動時開啟。
    const anchor = event.currentTarget as HTMLElement;
    if (this.hoveredTooltipElement === anchor && this.monsterTooltip()?.anchor === anchor) return;
    this.hoveredTooltipElement = anchor;
    this.showMonsterTooltip(event, id);
  }

  /** 鍵盤焦點進入怪物圖示時顯示提示。 */
  protected focusMonster(event: FocusEvent, id: string): void {
    this.showMonsterTooltip(event, id);
  }

  /** 點選怪物圖示後保留提示，方便觸控查看內容。 */
  protected pinMonster(event: MouseEvent, id: string): void {
    this.showMonsterTooltip(event, id, (event as PointerEvent).pointerType === 'touch');
  }

  /** 滑鼠進入浮層後，保留提示供閱讀和捲動。 */
  protected hoverTooltip(event: PointerEvent): void {
    this.hoveredTooltipElement = event.currentTarget as HTMLElement;
    clearTimeout(this.tooltipCloseTimer);
  }

  /** 滑鼠離開圖示或浮層後，讓滑鼠有時間移到另一側。 */
  protected leaveTooltip(event: PointerEvent): void {
    if (this.hoveredTooltipElement !== event.currentTarget) return;
    this.hoveredTooltipElement = null;
    this.scheduleTooltipClose();
  }

  /** 焦點離開圖示時，關閉由焦點開啟的提示。 */
  protected blurMonster(): void {
    this.scheduleTooltipClose();
  }

  /** 設定提示錨點，並清除上一個提示的關閉計時。 */
  private showMonsterTooltip(event: Event, id: string, pinned = false): void {
    clearTimeout(this.tooltipCloseTimer);
    const anchor = event.currentTarget as HTMLElement;
    const previous = this.monsterTooltip();
    this.monsterTooltip.set({ id, anchor, pinned: pinned || (previous?.anchor === anchor && previous.pinned) });
  }

  /** 滑鼠與鍵盤焦點都離開時關閉未固定的提示。 */
  private scheduleTooltipClose(): void {
    clearTimeout(this.tooltipCloseTimer);
    this.tooltipCloseTimer = setTimeout(() => {
      const tooltip = this.monsterTooltip();
      if (tooltip && !tooltip.pinned && !this.hoveredTooltipElement &&
          !tooltip.anchor.matches(':focus-visible')) this.closeMonsterTooltip();
    }, 150);
  }

  /** 關閉提示並清除停留狀態。 */
  private closeMonsterTooltip(): void {
    clearTimeout(this.tooltipCloseTimer);
    this.hoveredTooltipElement = null;
    this.monsterTooltip.set(null);
  }

  /** Escape 先關閉怪物提示，保留選關視窗和焦點。 */
  private readonly onTooltipEscape = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.repeat ||
      this.choosingDifficulty() || !this.monsterTooltip()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    this.closeMonsterTooltip();
  };

  /** 點擊圖示與浮層之外時關閉提示。 */
  private readonly onTooltipOutside = (event: PointerEvent): void => {
    const tooltip = this.monsterTooltip();
    const target = event.target as Node | null;
    if (!tooltip || tooltip.anchor.contains(target) || this.tooltipPanel()?.nativeElement.contains(target)) return;
    this.closeMonsterTooltip();
  };

  /** 以提示實際縮放比例定位，限制範圍在可見視窗內。 */
  private readonly layoutMonsterTooltip = (): void => {
    const anchor = this.monsterTooltip()?.anchor;
    const panel = this.tooltipPanel()?.nativeElement;
    if (anchor && panel) layoutRoTooltip(anchor, panel);
  };

  /** 依關卡頭目分類取用選關畫面的翻譯。 */
  protected bossType(mvp: boolean): string {
    return this.i18n.translate(mvp ? 'stage.selector.mvp' : 'stage.selector.mini');
  }

  protected readonly stateKey = entryStateKey;

  /** 按素材別名查找頭目或一般魔物的預覽精靈。 */
  protected monsterSprite(id: string): string {
    return this.monsterDefinition(id)?.sprite ?? getStageEncounters(this.expandedContent.enabled())[id]?.monsterAlias ?? id;
  }

  /** 顯示原生與擴充關卡共用的怪物譯名。 */
  protected monsterName(id: string): string {
    return this.i18n.translate(this.monsterDefinition(id)?.name ?? id);
  }

  /** 用本入口的頭目設定覆寫圖鑑基礎數值。 */
  private monsterDefinition(id: string) {
    const encounter = getStageEncounters(this.expandedContent.enabled())[id];
    const definition = getMonster(encounter?.monsterAlias ?? id) ?? encounter?.monster;
    const stage = this.encounter();
    const stats = stage?.mvp?.id === id ? stage.mvp.stats : stage?.minis.find((mini) => mini.id === id)?.stats;
    if (definition && stats) return { ...definition, ...stats };
    const gate = this.current().entry.gate;
    const level = (gate?.huntEncounter?.mobLevels ?? gate?.mobLevels)?.[id];
    return definition && level ? { ...definition, level } : definition;
  }

  /** 將出現秒數轉成分鐘與兩位數秒數。 */
  protected spawnTime(seconds: number): string {
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }

  /** 依目前素材根目錄取得卡片圖示。 */
  protected assetUrl(path: string): string {
    return resolveAssetUrl(path, this.assets.base());
  }

  /** 有其他角色通關時，請廣場確認是否跳過劇情。 */
  onSkipStory(): void {
    if (!this.canSkipStory()) return;
    const stage = this.selectedRow()?.stage;
    const storyId = stage?.story ?? (stage?.storyOnly ? stage.id : undefined);
    if (!storyId) return;
    const updated = applySkipStageStory(this.character(), storyId);
    this.storySkipped.emit({ storyId, character: updated });
  }

  /** 按「選擇難度」後，右側改為難度卡片；按「出發」才進入戰鬥。 */
  protected readonly choosingDifficulty = signal(false);

  /** 依目前關卡的解鎖狀態進入難度選擇或開始故事。 */
  onLaunch(isStory: boolean): void {
    if (isStory ? !this.selectedRow()?.canStartStory : !this.canStartNormal()) return;
    if (!isStory) {
      if ((this.selectedRow()?.stage.tier ?? 0) < TIER3_MODIFIER_MIN_STAGE_TIER) {
        this.difficulty.update(clearTier3Modifiers);
      }
      this.closeMonsterTooltip();
      this.lootQuery.set('');
      this.choosingDifficulty.set(true);
      return;
    }
    this.startStage(true);
  }

  /** 難度確認（「出發」）：儲存難度後進入戰鬥。 */
  protected confirmDifficulty(): void {
    if (!this.choosingDifficulty()) return;
    this.choosingDifficulty.set(false);
    this.startStage(false);
  }

  /** 回到關卡資訊，保留已選的難度。 */
  protected cancelDifficulty(): void {
    this.choosingDifficulty.set(false);
  }

  /** 送出前重新核對目前入口，期間角色可能換裝。 */
  private startStage(isStory: boolean): void {
    const row = this.selectedRow();
    if (!row || (isStory ? !row.canStartStory : !this.canStartNormal())) return;
    const preferences = this.difficulty();
    const pending = row.stage.tier >= TIER3_MODIFIER_MIN_STAGE_TIER ? preferences : clearTier3Modifiers(preferences);
    const savedDiff = this.diffRepo.save(pending, true);
    this.difficulty.set(savedDiff);
    const stageId = isStory && row.stage.story ? row.stage.story : row.stage.id;
    this.launched.emit({ stageId, isStory, difficulty: savedDiff });
  }
}
