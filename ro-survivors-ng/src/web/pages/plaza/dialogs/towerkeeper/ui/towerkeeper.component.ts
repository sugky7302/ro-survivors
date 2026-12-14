import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, input, output, signal, viewChild,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { readAccountStash } from '@web/adapters/account-stash';
import { CHARACTER_STORAGE_KEY } from '@game/characters';
import { CharacterRepository } from '@web/adapters/character';
import { patchProgressValues, progressRevision } from '@web/adapters/save-game';
import { getSkill } from '@game/skills';
import { SkillTooltipDirective } from '@web/ui/skill';
import {
  TOWER_BLOCKS, TOWER_RULES, TOWER_UPGRADES, towerSkillSelection, toggleTowerSkill, readTowerProgress,
  towerAvailablePoints, towerUpgradeCost, type TowerBestRecord, type TowerProgress,
} from '@game/stages';
import { AssetManifestService, resolveAssetUrl, resolveStageBannerUrl } from '@web/adapters/assets';
import { localeKeySegment, TranslatePipe, type TranslationArgs } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { RoButtonDirective, RoExpeditionWindowComponent, RoSpritePreviewComponent } from '@web/ui/controls';

const TowerTab = {
  Tower: 'tower',
  Skills: 'skills',
  Upgrades: 'upgrades',
  Records: 'records',
} as const;

/** 塔樓視窗可切換的內容分頁。 */
type TowerTab = (typeof TowerTab)[keyof typeof TowerTab];

interface TowerTabCard {
  readonly id: TowerTab;
  readonly label: string;
  readonly icon: string;
  readonly subtitle: string;
  readonly args?: TranslationArgs;
}

/** 在廣場顯示無盡塔進度並處理入塔與強化操作。 */
@Component({
  selector: 'towerkeeper',
  imports: [DatePipe, RoExpeditionWindowComponent, RoSpritePreviewComponent, RoButtonDirective, TranslatePipe, SkillTooltipDirective],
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
  readonly replays = input<readonly { id: string; floor: number; score: number }[]>([]);

  readonly enterTower = output<number>();
  readonly requestUpgrade = output<string>();
  readonly reset = output<void>();
  readonly close = output<void>();
  readonly replay = output<string>();

  private readonly assets = inject(AssetManifestService);
  private readonly characters = inject(CharacterRepository);
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly detail = viewChild<ElementRef<HTMLElement>>('detail');

  protected readonly upgrades = TOWER_UPGRADES;
  protected readonly resetCost = TOWER_RULES.resetKafra;
  protected readonly skillLimit = computed(() => this.selection().limit);
  protected readonly activeTab = signal<TowerTab>('tower');
  protected readonly saveError = signal(false);
  readonly selectedFloor = signal(1);

  protected readonly floorBlocks = TOWER_BLOCKS.map((block, index) => ({
    stageId: block.id,
    name: block.nameKey,
    first: index * TOWER_RULES.floorsPerBlock + 1,
    last: (index + 1) * TOWER_RULES.floorsPerBlock,
  }));
  /** 取得塔樓配技清單的技能名稱 key。 */
  protected skillName(id: string): string {
    return `skill.${localeKeySegment(id)}.name`;
  }

  protected readonly firstStage = this.floorBlocks[0].name;
  protected readonly availablePoints = computed(() => towerAvailablePoints(this.progress()));

  private readonly characterId = computed(() => this.route?.snapshot.queryParamMap.get('characterId') ?? this.characters.activeId());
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
  protected readonly skillSlots = computed(() => {
    const selected = [...this.fixedSkills(), ...this.chosenSkills()];
    return Array.from({ length: Math.max(this.skillLimit(), selected.length) }, (_, index) => getSkill(selected[index]));
  });

  protected readonly tabs = computed((): readonly TowerTabCard[] => {
    const best = this.bestRecord();
    return [
      { id: 'tower', label: 'tower.keeper.endlessTower', icon: 'tk_tower', subtitle: best ? 'tower.keeper.bestN' : 'tower.keeper.endlessFloors', args: best ? { n: best.score } : undefined },
      { id: 'skills', label: 'tower.keeper.skills', icon: 'tk_skills', subtitle: 'tower.keeper.nOfMaxChosen', args: { n: this.slotCount(), max: this.skillLimit() } },
      { id: 'upgrades', label: 'tower.keeper.upgrades', icon: 'tk_ups', subtitle: 'tower.keeper.nFreePoints', args: { n: this.availablePoints() } },
      { id: 'records', label: 'tower.keeper.ladder', icon: 'tk_ladder', subtitle: 'tower.keeper.localReplays' },
    ];
  });

  constructor() {
    effect(() => {
      const cap = Math.max(1, this.maxFloor());
      const preferred = Math.min(cap, Math.max(1, this.progress().reached));
      this.selectedFloor.set(preferred);
    });
  }

  protected selectTab(tab: TowerTab): void {
    this.activeTab.set(tab);
    const scroll = this.detail()?.nativeElement.parentElement;
    if (scroll) scroll.scrollTop = 0;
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

  protected iconUrl(id: string): string {
    return resolveAssetUrl(`icons/${id}.png`, this.assets.base());
  }

  protected blockArt(stageId: string): string {
    return `url("${resolveStageBannerUrl(stageId, this.assets.base())}")`;
  }

  protected onFloorInput(event: Event): void {
    const raw = Number((event.target as HTMLInputElement | null)?.value);
    if (!Number.isFinite(raw)) return;
    const cap = Math.max(1, this.maxFloor());
    this.selectedFloor.set(Math.max(1, Math.min(cap, Math.trunc(raw))));
  }

  protected upgradeCost(id: string): number {
    return towerUpgradeCost(id, this.progress().ups[id] ?? 0) ?? 0;
  }

  protected canBuyUpgrade(id: string, maximum: number): boolean {
    const rank = this.progress().ups[id] ?? 0;
    const cost = towerUpgradeCost(id, rank);
    return rank < maximum && cost !== undefined && cost <= this.availablePoints();
  }
}
