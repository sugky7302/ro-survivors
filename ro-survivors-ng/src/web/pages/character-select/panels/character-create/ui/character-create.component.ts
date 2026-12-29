import { firstRunTrial } from '@web/adapters/storage';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  canRaiseStat, CHARACTER_JOB_REFERENCES, characterNameError, DEFAULT_CHARACTER_LOOK, initialStats,
  PRIMARY_STATS, remainingStatPoints, rollStartingStats, STAT_MAXIMUM, STAT_MINIMUM, statUpgradeCost,
  type CharacterDraft, type CharacterLook, type CharacterV1, type PrimaryStat,
} from '@game/characters';
import { getJob, jobTranslationKey, JobId, type JobDef, type JobScaling } from '@game/jobs';
import { jobSkillIds, getSkill, SkillKind, type SkillDef } from '@game/skills';
import { SkillTooltipDirective } from '@web/ui/skill';
import { AssetManifestService, getDyeDefinitions, resolveManifestIconUrl } from '@web/adapters/assets';
import { localeKeySegment, TranslatePipe, TranslateService } from '@web/adapters/locale';
import { RoButtonDirective, RoItemIconDirective, RoWindowComponent } from '@web/ui/controls';
import {
  clothChoices,
  generateDraftName,
  hairChoices,
  hairColors,
  normalizeDraftLook,
} from '../model/draft-appearance';
import { CharacterPreviewComponent, type PreviewAction } from './character-preview.component';
import { PaletteSwatchComponent } from './palette-swatch.component';

const actions: readonly { id: PreviewAction; label: string }[] = [
  { id: 'idle', label: 'character.create.action.idle' },
  { id: 'walk', label: 'character.create.action.walk' },
  { id: 'ready', label: 'character.create.action.ready' },
  { id: 'attack', label: 'character.create.action.attack' },
  { id: 'cast', label: 'character.create.action.cast' },
  { id: 'sit', label: 'character.create.action.sit' },
];
const nameErrors = {
  'invalid-name': 'character.name.invalid',
  'blocked-name': 'character.name.blocked',
  'duplicate-name': 'character.name.duplicate',
};

/** 依原作 eG：由職業攻擊類型決定主屬性。 */
const SCALING_MAIN_STAT: Readonly<Record<JobScaling, PrimaryStat>> = {
  melee: 'str',
  ranged: 'dex',
  magic: 'int',
};

/** 依原作 Dd：服事依二轉路線同時標記 INT 與 STR。 */
const SPECIAL_MAIN_STATS: Readonly<
  Partial<Record<JobId, { readonly stats: readonly PrimaryStat[]; readonly noteKey: string }>>
> = {
  acolyte: {
    stats: ['int', 'str'],
    noteKey: 'character.create.acolyteDamageStat',
  },
};

@Component({
  selector: 'app-character-create',
  imports: [
    SkillTooltipDirective,
    CharacterPreviewComponent,
    PaletteSwatchComponent,
    RoWindowComponent,
    RoButtonDirective, RoItemIconDirective,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './character-create.component.html',
  styleUrl: './character-create.component.css',
})
/** 提供創角資料輸入、外觀預覽及本地化說明。 */
export class CharacterCreateComponent {
  readonly slot = input.required<number>();
  readonly characters = input.required<readonly CharacterV1[]>();
  readonly dyes = input<readonly (number | string)[]>([]);
  readonly storageError = input('');
  readonly created = output<CharacterDraft>();
  readonly cancelled = output<void>();

  private readonly assets = inject(AssetManifestService);
  private readonly i18n = inject(TranslateService);
  private readonly destroy = inject(DestroyRef);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly trial = firstRunTrial;
  protected readonly segment = localeKeySegment;
  protected readonly playIndex = signal(0);
  protected readonly plays = computed(() => {
    const choices: Record<string, string[]> = {
      swordsman: ['bash', 'sword_dance'],
      mage: ['firebolt', 'lightning'],
      archer: ['double_strafe', 'arrow_shower'],
      acolyte: ['holy_light', 'holy_smite'],
      thief: ['envenom', 'throw_stone'],
      merchant: ['mammonite', 'cart_revolution'],
      taekwon: ['tornado_kick', 'heel_drop'],
      ninja: ['shuriken', 'flaming_petals'],
      gunslinger: ['triple_action', 'rapid_shower'],
    };
    return (choices[this.job()] ?? []).map(id => getSkill(id)).filter(skill => !!skill);
  });

  protected readonly jobs = CHARACTER_JOB_REFERENCES.filter((entry) => entry.rank === 1);
  protected readonly job = signal<JobId>(JobId.Swordsman);
  protected readonly look = signal<CharacterLook>(DEFAULT_CHARACTER_LOOK);
  protected readonly stats = signal(initialStats());
  protected readonly name = signal('');
  protected readonly error = signal('');
  protected readonly direction = signal(0);
  protected readonly actionIndex = signal(0);
  protected readonly action = computed(() => actions[this.actionIndex()]);
  protected readonly primaryStats = PRIMARY_STATS;
  protected readonly statMin = STAT_MINIMUM;
  protected readonly statMax = STAT_MAXIMUM;
  protected readonly statPoints = computed(() => remainingStatPoints(1, this.stats()));

  protected readonly selectedJob = computed<JobDef | undefined>(() => getJob(this.job()));
  protected readonly startSkill = computed<SkillDef | undefined>(() => {
    const startId = this.selectedJob()?.start;
    return startId ? getSkill(startId) : undefined;
  });
  protected readonly jobSkills = computed<readonly SkillDef[]>(() =>
    jobSkillIds(this.job())
      .map((id) => getSkill(id))
      .filter((skill): skill is SkillDef => skill !== undefined && (skill.kind === SkillKind.Basic || skill.kind === SkillKind.Active)),
  );
  protected readonly mainStats = computed<readonly PrimaryStat[]>(() => {
    const special = SPECIAL_MAIN_STATS[this.job()];
    if (special) return special.stats;
    const scaling = this.selectedJob()?.scaling ?? 'melee';
    return [SCALING_MAIN_STAT[scaling]];
  });
  protected readonly mainStatNote = computed(() => {
    const jobId = this.job();
    const special = SPECIAL_MAIN_STATS[jobId];
    if (special) return this.i18n.t(special.noteKey);
    const stat = this.mainStats()[0].toUpperCase();
    const jobName = this.label(jobId);
    return this.i18n.t('character.create.damageStat', { stat, job: jobName });
  });
  protected readonly hairList = computed(() => hairChoices(this.assets.manifest(), this.look().gender));
  protected readonly hairCounter = computed(() => {
    const list = this.hairList();
    const index = list.indexOf(this.look().hair);
    return `${(index >= 0 ? index : 0) + 1} / ${list.length}`;
  });
  protected readonly displayError = computed(() => {
    const key = this.error() || this.storageError();
    return key ? this.i18n.t(key) : '';
  });

  protected readonly hairPart = computed(
    () => this.assets.manifest()?.characters.heads[this.look().gender]?.[String(this.look().hair)],
  );
  protected readonly bodyPart = computed(
    () => this.assets.manifest()?.characters.bodies[this.job()]?.[this.look().gender],
  );
  protected readonly hairSwatches = computed(() => hairColors(this.assets.manifest(), this.look()));
  protected readonly clothSwatches = computed(() =>
    clothChoices(this.assets.manifest(), this.job(), this.look().gender, this.dyes()),
  );
  protected readonly busy = this.assets.loading;
  protected readonly assetError = signal(false);

  constructor() {
    afterNextRender(() => {
      this.dialog().nativeElement.showModal();
      this.loadAssets();
    });
  }

  protected loadAssets(): void {
    this.assetError.set(false);
    void this.assets
      .load()
      .then(() => {
        if (!this.destroy.destroyed) this.updateLook(this.look());
      })
      .catch(() => {
        if (!this.destroy.destroyed) this.assetError.set(true);
      });
  }

  /** 顯示職業在創角畫面的通用名稱。 */
  protected label(id: JobId): string {
    const job = getJob(id);
    return job ? this.i18n.t(jobTranslationKey(job)) : id;
  }

  /** 共用技能圖示的替代文字與顯示名稱。 */
  protected skillName(skill: SkillDef): string {
    return this.i18n.t(`skill.${localeKeySegment(skill.id)}.name`);
  }

  /** 顯示角色素質的既有縮寫。 */
  protected statName(stat: PrimaryStat): string {
    return this.i18n.t(`attribute.stat.${stat}`);
  }

  /** 依目前語系顯示所選職業的介紹。 */
  protected description(): string {
    const key = getJob(this.job())?.descKey;
    return key ? this.i18n.t(key) : '';
  }

  protected iconUrl(iconId: string | undefined): string | null {
    const manifest = this.assets.manifest();
    if (!manifest?.icons || !iconId) return null;
    return resolveManifestIconUrl(manifest, iconId, this.assets.base());
  }

  protected jobIconUrl(jobId: JobId): string | null {
    const startId = getJob(jobId)?.start;
    const iconId = startId ? getSkill(startId)?.icon : undefined;
    return this.iconUrl(iconId);
  }

  /** 取得職業按鈕的本地化說明。 */
  protected jobTitle(jobId: JobId): string {
    const job = getJob(jobId);
    return job ? this.i18n.t(jobTranslationKey(job, 'description')) : '';
  }

  /** 選擇一轉職業，並以該職業的可用外觀更新預覽。 */
  protected chooseJob(job: JobId): void {
    this.error.set('');
    this.job.set(job);
    this.updateLook(this.look());
  }

  protected updateLook(look: CharacterLook): void {
    this.look.set(normalizeDraftLook(look, this.assets.manifest(), this.job(), this.dyes()));
  }

  protected stepHair(step: number): void {
    const look = this.look();
    const choices = this.hairList();
    const index = (choices.indexOf(look.hair) + step + choices.length) % choices.length;
    this.updateLook({ ...look, hair: choices[index] });
  }

  /** 依調色盤列識別基礎顏色與成就染料的譯文。 */
  protected swatchLabel(row: number, cloth = false): string {
    const manifest = this.assets.manifest();
    const dye =
      cloth && manifest
        ? getDyeDefinitions(manifest).find((entry) => entry.row === row)
        : undefined;
    return row === 0 ? 'character.create.originalColor'
      : dye ? `character.dye.${dye.row}.name` : 'character.create.numberedColor';
  }

  protected rotate(step: number): void {
    this.direction.update((angle) => (angle + step + 8) % 8);
  }

  protected nextAction(): void {
    this.actionIndex.update((index) => (index + 1) % actions.length);
  }

  protected isMainStat(stat: PrimaryStat): boolean {
    return this.mainStats().includes(stat);
  }

  protected statCost(stat: PrimaryStat): number {
    return statUpgradeCost(this.stats()[stat]);
  }

  protected canRaise(stat: PrimaryStat): boolean {
    return canRaiseStat(1, this.stats(), stat);
  }

  /** 在初始素質預算內增加或退回屬性點。 */
  protected changeStat(stat: PrimaryStat, step: -1 | 1): void {
    if (step === 1 ? !this.canRaise(stat) : this.stats()[stat] <= this.statMin) return;
    this.error.set('');
    this.stats.update((stats) => ({ ...stats, [stat]: stats[stat] + step }));
  }

  /** 從全部可建立職業選擇角色，並產生合法的初始外觀與素質。 */
  protected randomize(): void {
    const choose = <T>(choices: readonly T[]): T =>
      choices[Math.floor(Math.random() * choices.length)];
    const manifest = this.assets.manifest();
    const job = choose(this.jobs).id;
    const gender = choose(['m', 'f'] as const);
    const hair = choose(hairChoices(manifest, gender).slice(0, 30));
    const next = { gender, hair, hairColor: 0, cloth: 0 };
    this.error.set('');
    this.job.set(job);
    this.updateLook({
      ...next,
      hairColor: choose(hairColors(manifest, next)),
      cloth: choose(clothChoices(manifest, job, gender, this.dyes())),
    });
    if (!this.name().trim()) {
      this.name.set(
        generateDraftName([Math.random(), Math.random(), Math.random(), Math.random()]),
      );
    }
    this.stats.set(rollStartingStats(Array.from({ length: 24 }, () => Math.random())));
  }

  /** 在名稱、資源與提交狀態符合條件時送出角色草稿。 */
  protected submit(event: Event): void {
    event.preventDefault();
    const name = this.name();
    const error = characterNameError(name, this.characters());
    this.error.set(error ? nameErrors[error] : '');
    if (error || this.busy() || this.assetError()) return;
    if (this.trial && !this.characters().length) {
      this.trial.core = this.plays()[this.playIndex()]?.id ?? '';
    }
    this.created.emit({
      name,
      slot: this.slot(),
      job: this.job(),
      look: this.look(),
      stats: this.stats(),
    });
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    this.dialog().nativeElement.close();
    this.cancelled.emit();
  }
}
