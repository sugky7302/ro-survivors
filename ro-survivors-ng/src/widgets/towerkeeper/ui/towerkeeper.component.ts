import { isJobId } from '@entities/job';
import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, input, output, signal, viewChild,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { readAccountStash } from '@entities/account-stash';
import { CHARACTER_STORAGE_KEY, CharacterRepository } from '@entities/character';
import { getEquipmentById, isTwoHandedWeapon } from '@entities/item';
import { patchProgressValues, progressRevision } from '@entities/save-game';
import { getJobSkillPool, getSkill, SkillTooltipDirective, type SkillDef } from '@entities/skill';
import { getJobLineage, getTalentById } from '@entities/talent';
import {
  TOWER_BLOCKS, TOWER_RULES, TOWER_UPGRADES, canPreselectTowerSkill, isTowerActiveSkill, readTowerProgress,
  towerAvailablePoints, towerUpgradeCost, type TowerBestRecord, type TowerProgress,
} from '@entities/tower';
import { AssetManifestService, resolveAssetUrl, resolveStageBannerUrl } from '@shared/lib/assets';
import { localeKeySegment, TranslatePipe, type TranslationArgs } from '@shared/lib/i18n';
import { LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import { RoButtonDirective, RoExpeditionWindowComponent, RoSpritePreviewComponent } from '@shared/ui';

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
  protected readonly skillLimit = TOWER_RULES.skillSlots;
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

  private readonly gear = computed(() => {
    const character = this.activeCharacter();
    if (!character) return { weapon: undefined, shield: false };
    const stash = readAccountStash(this.storage, this.roster());
    const equipped = character.equipped ?? {};
    const weaponId = stash.inventory.find(({ uid }) => uid === equipped['weapon'])?.itemId;
    const weapon = weaponId === undefined ? undefined : getEquipmentById(weaponId);
    return { weapon: weapon?.wtype, shield: !!equipped['shield'] && !isTwoHandedWeapon(weapon) };
  });

  private readonly lineage = computed(() => {
    const character = this.activeCharacter();
    const job = character?.promotion ?? character?.job;
    return job && isJobId(job) ? getJobLineage(job) : [];
  });

  private readonly talents = computed(() => {
    const jobs = this.lineage();
    return Object.entries(this.activeCharacter()?.talents ?? {}).flatMap(([id, rank]) => {
      const talent = getTalentById(id);
      return rank > 0 && talent && jobs.includes(talent.job) ? [talent] : [];
    });
  });

  protected readonly fixedSkills = computed(() => {
    const { weapon, shield } = this.gear();
    const ids = this.talents().flatMap((talent) => {
      if (!talent.start || !isTowerActiveSkill(talent.start.skill)) return [];
      if (talent.needsShield && !shield) return [];
      if (talent.weapons?.length && !talent.weapons.includes(weapon ?? '')) return [];
      return [talent.start.skill];
    });
    return [...new Set(ids)].slice(0, this.skillLimit);
  });

  protected readonly skillPool = computed(() => {
    const fixed = this.fixedSkills();
    const { weapon, shield } = this.gear();
    const learned = this.talents().flatMap(({ learn }) => learn ? [learn] : []);
    const ids = new Set([...fixed, ...this.lineage().flatMap(getJobSkillPool), ...learned]);
    return [...ids].flatMap((id): SkillDef[] => {
      const skill = getSkill(id);
      return skill && (fixed.includes(id) || canPreselectTowerSkill(id, weapon, shield)) ? [skill] : [];
    });
  });

  protected readonly chosenSkills = computed(() => {
    const fixed = this.fixedSkills();
    const available = new Set(this.skillPool().map(({ id }) => id));
    return this.skillProgress().skills.filter((id) => available.has(id) && !fixed.includes(id));
  });
  protected readonly slotCount = computed(() => this.fixedSkills().length + this.chosenSkills().length);
  protected readonly skillSlots = computed(() => {
    const selected = [...this.fixedSkills(), ...this.chosenSkills()];
    return Array.from({ length: Math.max(this.skillLimit, selected.length) }, (_, index) => getSkill(selected[index]));
  });

  protected readonly tabs = computed((): readonly TowerTabCard[] => {
    const best = this.bestRecord();
    return [
      { id: 'tower', label: 'tower.keeper.endlessTower', icon: 'tk_tower', subtitle: best ? 'tower.keeper.bestN' : 'tower.keeper.endlessFloors', args: best ? { n: best.score } : undefined },
      { id: 'skills', label: 'tower.keeper.skills', icon: 'tk_skills', subtitle: 'tower.keeper.nOfMaxChosen', args: { n: this.slotCount(), max: this.skillLimit } },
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

  protected toggleSkill(id: string): void {
    if (this.fixedSkills().includes(id) || !this.skillPool().some((skill) => skill.id === id)) return;
    const characterId = this.characterId();
    if (!characterId) return;
    try {
      const roster = this.characters.read();
      const current = roster.find((character) => character.id === characterId);
      if (!current) return;
      const progress = readTowerProgress(current['endless']) ?? this.progress();
      const currentSkills = this.chosenSkills();
      const chosen = currentSkills.includes(id)
        ? currentSkills.filter((skill) => skill !== id)
        : [...currentSkills, id];
      if (chosen.length > currentSkills.length && this.slotCount() >= this.skillLimit) return;
      const updated = roster.map((character) => character.id === characterId
        ? { ...character, endless: { ...progress, skills: chosen } }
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
