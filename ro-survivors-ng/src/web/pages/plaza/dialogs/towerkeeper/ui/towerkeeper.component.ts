import {
  ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, inject, input, linkedSignal, output, signal, viewChild,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { readAccountStash } from '@web/adapters/account-stash';
import { CHARACTER_STORAGE_KEY } from '@game/characters';
import { getMonster } from '@game/monsters';
import { CharacterRepository } from '@web/adapters/character';
import { patchProgressValues, progressRevision } from '@web/adapters/save-game';
import { getSkill } from '@game/skills';
import { SkillTooltipDirective } from '@web/ui/skill';
import {
  TOWER_BLOCKS, TOWER_RULES, TOWER_UPGRADES, towerSkillSelection, toggleTowerSkill, readTowerProgress,
  towerAvailablePoints, towerFloorSpec, towerUnlockMvpIds, towerUpgradeCost, type TowerBestRecord, type TowerProgress,
} from '@game/stages';
import { AssetManifestService, resolveAssetUrl, resolveStageBannerUrl } from '@web/adapters/assets';
import { formatLocale, localeKeySegment, TranslatePipe, TranslateService } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { RoButtonDirective, RoItemIconDirective, RoTabsComponent, RoWindowComponent } from '@web/ui/controls';

const TAB_KEYS = {
  tower: 'tower.keeper.floor',
  skills: 'tower.keeper.skills',
  upgrades: 'tower.keeper.upgrades',
  records: 'tower.keeper.ladder',
} as const;

const UPGRADE_GROUPS = [
  { label: 'tower.keeper.damageGroup', ids: ['damage', 'crit', 'critDmg', 'boss', 'dot'] },
  { label: 'tower.keeper.castingGroup', ids: ['haste', 'cast', 'double', 'area', 'reach'] },
  { label: 'tower.keeper.hitGroup', ids: ['targets', 'proj', 'repeat', 'pierce'] },
  { label: 'tower.keeper.survivalGroup', ids: ['hp', 'guard', 'flee', 'regen', 'lifesteal', 'speed'] },
] as const;

/** 在廣場顯示無盡塔進度並處理入塔與強化操作。 */
@Component({
  selector: 'towerkeeper',
  imports: [RoWindowComponent, RoTabsComponent, RoButtonDirective, RoItemIconDirective, TranslatePipe, SkillTooltipDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './towerkeeper.component.html',
  styleUrl: './towerkeeper.component.css',
})
export class TowerkeeperComponent {
  readonly progress = input.required<TowerProgress>();
  readonly kafra = input.required<number>();
  readonly eligible = input<boolean>(true);
  readonly maxFloor = input<number>(10);
  readonly bestRecord = input<TowerBestRecord | undefined>(undefined);
  readonly replays = input<readonly { id: string; floor: number; score: number; startedAt?: number }[]>([]);

  readonly enterTower = output<number>();
  readonly requestUpgrade = output<string>();
  readonly reset = output<void>();
  readonly close = output<void>();
  readonly replay = output<string>();
  readonly viewJob = output<void>();
  readonly viewStage = output<string>();

  private readonly assets = inject(AssetManifestService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly i18n = inject(TranslateService);
  private readonly characters = inject(CharacterRepository);
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly detail = viewChild.required<ElementRef<HTMLElement>>('detail');
  private readonly resetDialog = viewChild.required<ElementRef<HTMLDialogElement>>('resetDialog');
  private readonly resetButton = viewChild<ElementRef<HTMLButtonElement>>('resetButton');
  private readonly resetCancel = viewChild.required<ElementRef<HTMLButtonElement>>('resetCancel');

  protected readonly upgradeGroups = UPGRADE_GROUPS.map(({ label, ids }) => ({
    label, items: TOWER_UPGRADES.filter(item => ids.some(id => id === item.id)),
  }));
  protected readonly resetCost = TOWER_RULES.resetKafra;
  protected readonly canReset = computed(() => this.progress().spent > 0 && this.kafra() >= this.resetCost);
  protected readonly skillLimit = computed(() => this.selection().limit);
  protected readonly activeTab = signal('tower');
  protected readonly saveError = signal(false);
  private readonly characterId = computed(() => this.route?.snapshot.queryParamMap.get('characterId') ?? this.characters.activeId());
  protected readonly manualFloor = linkedSignal({
    source: this.characterId,
    computation: (): number | null => null,
  });
  readonly selectedFloor = computed(() => {
    const cap = Math.max(1, this.maxFloor());
    return Math.min(cap, Math.max(1, this.manualFloor() ?? this.progress().reached));
  });
  protected readonly floorSpec = computed(() => towerFloorSpec(this.selectedFloor()));
  protected readonly canEnter = computed(() => this.eligible() && this.maxFloor() > 0);

  protected readonly floorBlocks = TOWER_BLOCKS.map((block, index) => ({
    stageId: block.id,
    name: block.nameKey,
    mvpId: block.mvpId,
    mvpName: getMonster(block.mvpId)?.name ?? block.mvpId,
    first: index * TOWER_RULES.floorsPerBlock + 1,
    last: (index + 1) * TOWER_RULES.floorsPerBlock,
  }));
  protected readonly currentBlock = computed(() => this.floorBlocks[this.floorSpec()?.block ?? 0]);
  protected readonly nextBlock = computed(() => this.floorBlocks.find(block => block.first > this.maxFloor()));
  protected readonly nextMvpNames = computed(() => {
    const block = this.nextBlock();
    if (!block) return '';
    const names = towerUnlockMvpIds(block.mvpId).map(id => this.i18n.translate(getMonster(id)?.name ?? id));
    return new Intl.ListFormat(formatLocale(this.i18n.locale(), 'interface'), { type: 'disjunction' }).format(names);
  });
  /** 取得塔樓配技清單的技能名稱 key。 */
  protected skillName(id: string): string {
    return `skill.${localeKeySegment(id)}.name`;
  }

  protected readonly availablePoints = computed(() => towerAvailablePoints(this.progress()));

  private readonly roster = computed(() => {
    progressRevision();
    return this.characters.read();
  });
  private readonly activeCharacter = computed(() => this.roster().find(({ id }) => id === this.characterId()));
  private readonly skillProgress = computed(() => readTowerProgress(this.activeCharacter()?.['endless']) ?? this.progress());

  private readonly selection = computed(() => {
    const character = this.activeCharacter();
    const inventory = character ? readAccountStash(this.storage, this.roster()).inventory : [];
    return towerSkillSelection(character, inventory, this.skillProgress());
  });

  protected readonly fixedSkills = computed(() => this.selection().fixed);
  protected readonly skillPool = computed(() => this.selection().pool);
  protected readonly chosenSkills = computed(() => this.selection().chosen);
  protected readonly slotCount = computed(() => this.fixedSkills().length + this.chosenSkills().length);
  protected readonly loadoutSkillNames = computed(() => {
    const names = [...this.fixedSkills(), ...this.chosenSkills()]
      .map(id => this.i18n.translate(this.skillName(id)));
    return new Intl.ListFormat(formatLocale(this.i18n.locale(), 'interface'), { type: 'unit' }).format(names);
  });
  protected readonly skillSlots = computed(() => {
    const selected = [...this.fixedSkills(), ...this.chosenSkills()];
    return Array.from({ length: Math.max(this.skillLimit(), selected.length) }, (_, index) => getSkill(selected[index]));
  });

  protected readonly tabs = computed(() => Object.entries(TAB_KEYS).map(([id, key]) => ({
    id, label: this.i18n.translate(key),
  })));
  private readonly numberFormat = computed(() => new Intl.NumberFormat(formatLocale(this.i18n.locale(), 'interface')));
  private readonly dateFormat = computed(() => new Intl.DateTimeFormat(formatLocale(this.i18n.locale(), 'interface'), {
    dateStyle: 'short', timeStyle: 'short',
  }));

  /** 初次開啟時將焦點放到樓層頁籤，供鍵盤直接切換四頁。 */
  constructor() {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus());
  }

  /** 切換內容並回到捲動區頂端，保留已選樓層。 */
  protected selectTab(tab: string): void {
    this.activeTab.set(tab);
    this.detail().nativeElement.scrollTop = 0;
  }

  /** 使用介面語系格式化分數與點數。 */
  protected number(value: number): string {
    return this.numberFormat().format(value);
  }

  /** 只格式化有記錄的場次時間，保留舊重播的缺值狀態。 */
  protected date(value: number | undefined): string {
    return value && Number.isFinite(new Date(value).getTime()) ? this.dateFormat().format(value) : '—';
  }

  /** 開啟確認並優先聚焦取消，交易仍由廣場驗證並儲存。 */
  protected showReset(): void {
    if (!this.canReset()) return;
    this.resetDialog().nativeElement.showModal();
    this.resetCancel().nativeElement.focus();
  }

  /** 取消確認或送出仍有效的重置要求，關閉後將焦點交回強化頁。 */
  protected finishReset(confirm: boolean, event?: Event): void {
    event?.preventDefault();
    const dialog = this.resetDialog().nativeElement;
    if (!dialog.open) return;
    dialog.close();
    if (confirm && this.canReset()) {
      this.reset.emit();
      this.host.nativeElement.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
    } else {
      this.resetButton()?.nativeElement.focus();
    }
  }

  /** 儲存最新配裝允許的變更，寫入失敗時顯示錯誤。 */
  protected toggleSkill(id: string): void {
    const characterId = this.characterId();
    if (!characterId) return;
    try {
      const roster = this.characters.read();
      const current = roster.find((character) => character.id === characterId);
      if (!current) return;
      const progress = readTowerProgress(current['endless']) ?? this.progress();
      const next = toggleTowerSkill(current, readAccountStash(this.storage, roster).inventory, progress, id);
      if (!next) return;
      const updated = roster.map((character) => character.id === characterId
        ? { ...character, endless: next }
        : character);
      patchProgressValues(this.storage, new Map([[CHARACTER_STORAGE_KEY, updated]]));
      this.saveError.set(false);
    } catch {
      this.saveError.set(true);
    }
  }

  /** 解析技能圖示，沿用遊戲目前選用的素材來源。 */
  protected iconUrl(id: string): string {
    return resolveAssetUrl(`icons/${id}.png`, this.assets.base());
  }

  /** 取得對應區域在選關及塔樓共用的封面。 */
  protected blockArt(stageId: string): string {
    return resolveStageBannerUrl(stageId, this.assets.base());
  }

  /** 僅採用可用的整數樓層，允許玩家先清空欄位再輸入。 */
  protected onFloorInput(event: Event): void {
    const raw = (event.target as HTMLInputElement).valueAsNumber;
    if (!Number.isFinite(raw)) return;
    const cap = Math.max(1, this.maxFloor());
    this.manualFloor.set(Math.max(1, Math.min(cap, Math.trunc(raw))));
  }

  /** 讀取目前階級下一次購買的塔點需求，滿級時回傳零。 */
  protected upgradeCost(id: string): number {
    return towerUpgradeCost(id, this.progress().ups[id] ?? 0) ?? 0;
  }

  /** 依實際上限與可用塔點判斷可否購買一級。 */
  protected canBuyUpgrade(id: string, maximum: number): boolean {
    const rank = this.progress().ups[id] ?? 0;
    const cost = towerUpgradeCost(id, rank);
    return rank < maximum && cost !== undefined && cost <= this.availablePoints();
  }
}
