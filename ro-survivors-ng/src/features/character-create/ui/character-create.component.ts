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
  canRaiseStat,
  CHARACTER_JOB_REFERENCES,
  characterNameError,
  DEFAULT_CHARACTER_LOOK,
  initialStats,
  PRIMARY_STATS,
  remainingStatPoints,
  rollStartingStats,
  STAT_MAXIMUM,
  STAT_MINIMUM,
  statUpgradeCost,
} from '@entities/character';
import type {
  CharacterDraft,
  CharacterJobId,
  CharacterLook,
  CharacterV1,
  PrimaryStat,
} from '@entities/character';
import { getJob, type JobDef, type JobScaling } from '@entities/job';
import { getJobSkillPool, getSkill, SkillTooltipDirective, type SkillDef } from '@entities/skill';
import { findSecretJobStage } from '@entities/stage';
import { AssetManifestService, getDyeDefinitions, resolveManifestIconUrl } from '@shared/lib/assets';
import { TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { RoButtonDirective, RoWindowComponent } from '@shared/ui';
import {
  clothChoices,
  generateDraftName,
  hairChoices,
  hairColors,
  normalizeDraftLook,
} from '../model/draft-appearance';
import { CharacterPreviewComponent } from './character-preview.component';
import type { PreviewAction } from './character-preview.component';
import { PaletteSwatchComponent } from './palette-swatch.component';

const actions: readonly { id: PreviewAction; label: string }[] = [
  { id: 'idle', label: 'Quieto' },
  { id: 'walk', label: 'Andar' },
  { id: 'ready', label: 'Combate' },
  { id: 'attack', label: 'Atacar' },
  { id: 'cast', label: 'Lanzar' },
  { id: 'sit', label: 'Sentado' },
];
const nameErrors = {
  'invalid-name': 'El nombre debe tener entre 2 y 16 letras, números, espacios, _ o -.',
  'blocked-name': 'Ese nombre no está permitido.',
  'duplicate-name': 'Ya existe un personaje con ese nombre.',
};

/** 依原作 eG：由職業攻擊類型決定主屬性。 */
const SCALING_MAIN_STAT: Readonly<Record<JobScaling, PrimaryStat>> = {
  melee: 'str',
  ranged: 'dex',
  magic: 'int',
};

/** 依原作 Dd：服事依二轉路線同時標記 INT 與 STR。 */
const SPECIAL_MAIN_STATS: Readonly<
  Partial<Record<CharacterJobId, { readonly stats: readonly PrimaryStat[]; readonly noteKey: string }>>
> = {
  acolyte: {
    stats: ['int', 'str'],
    noteKey: 'Daño del Acolyte: INT camino de Priest, STR camino de Monk.',
  },
};

@Component({
  selector: 'app-character-create',
  imports: [
    SkillTooltipDirective,
    CharacterPreviewComponent,
    PaletteSwatchComponent,
    RoWindowComponent,
    RoButtonDirective,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './character-create.component.html',
  styleUrl: './character-create.component.css',
})
export class CharacterCreateComponent {
  readonly slot = input.required<number>();
  readonly characters = input.required<readonly CharacterV1[]>();
  readonly unlocks = input<readonly string[]>([]);
  readonly dyes = input<readonly number[]>([]);
  readonly storageError = input('');
  readonly created = output<CharacterDraft>();
  readonly cancelled = output<void>();

  private readonly assets = inject(AssetManifestService);
  private readonly i18n = inject(TranslateService);
  private readonly destroy = inject(DestroyRef);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly jobs = CHARACTER_JOB_REFERENCES.filter((entry) => entry.rank === 1);
  protected readonly job = signal<CharacterJobId>('swordsman');
  protected readonly look = signal<CharacterLook>(DEFAULT_CHARACTER_LOOK);
  protected readonly stats = signal(initialStats());
  protected readonly name = signal('');
  protected readonly error = signal('');
  protected readonly lockedJobError = signal<CharacterJobId | null>(null);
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
    getJobSkillPool(this.job())
      .map((id) => getSkill(id))
      .filter((skill): skill is SkillDef => skill !== undefined && (skill.kind === 'basic' || skill.kind === 'active')),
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
    if (special) return this.i18n.translate(special.noteKey);
    const stat = this.mainStats()[0].toUpperCase();
    const jobName = this.i18n.translate(this.label(jobId));
    return this.i18n.translate('{stat}: de ella sale el daño del {job}.', { stat, job: jobName });
  });
  protected readonly hairList = computed(() => hairChoices(this.assets.manifest(), this.look().gender));
  protected readonly hairCounter = computed(() => {
    const list = this.hairList();
    const index = list.indexOf(this.look().hair);
    return `${(index >= 0 ? index : 0) + 1} / ${list.length}`;
  });
  protected readonly displayError = computed(() => {
    const lockedJob = this.lockedJobError();
    if (lockedJob) return `🔒 ${this.lockReason(lockedJob)}`;
    const raw = this.error() || this.storageError();
    return raw ? this.i18n.translate(raw) : '';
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

  protected label(job: CharacterJobId): string {
    return getJob(job)?.name ?? job;
  }

  protected description(): string {
    return getJob(this.job())?.desc ?? '';
  }

  protected iconUrl(iconId: string | undefined): string | null {
    const manifest = this.assets.manifest();
    if (!manifest?.icons || !iconId) return null;
    return resolveManifestIconUrl(manifest, iconId, this.assets.base());
  }

  protected jobIconUrl(jobId: CharacterJobId): string | null {
    const startId = getJob(jobId)?.start;
    const iconId = startId ? getSkill(startId)?.icon : undefined;
    return this.iconUrl(iconId);
  }

  protected locked(job: CharacterJobId): boolean {
    return this.jobs.some(
      (entry) => entry.id === job && entry.tier === 'extended' && !this.unlocks().includes(job),
    );
  }

  protected lockReason(jobId: CharacterJobId): string {
    const jobName = this.i18n.translate(this.label(jobId));
    const stage = findSecretJobStage(jobId);
    if (stage) {
      return this.i18n.translate('{job} se desbloquea con un secreto de {stage}', {
        job: jobName,
        stage: this.i18n.translate(stage.name),
      });
    }
    return this.i18n.translate('{job} se desbloquea con un secreto', { job: jobName });
  }

  protected jobTitle(jobId: CharacterJobId): string {
    if (this.locked(jobId)) return this.lockReason(jobId);
    return this.i18n.translate(getJob(jobId)?.desc ?? '');
  }

  protected chooseJob(job: CharacterJobId): void {
    if (this.locked(job)) {
      this.error.set('');
      this.lockedJobError.set(job);
      return;
    }
    this.error.set('');
    this.lockedJobError.set(null);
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

  protected swatchLabel(row: number, cloth = false): string {
    const manifest = this.assets.manifest();
    const dye =
      cloth && manifest
        ? getDyeDefinitions(manifest).find((entry) => entry.row === row)
        : undefined;
    return row === 0 ? 'Original' : (dye?.name ?? 'Color {n}');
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

  protected changeStat(stat: PrimaryStat, step: -1 | 1): void {
    if (step === 1 ? !this.canRaise(stat) : this.stats()[stat] <= this.statMin) return;
    this.error.set('');
    this.lockedJobError.set(null);
    this.stats.update((stats) => ({ ...stats, [stat]: stats[stat] + step }));
  }

  protected randomize(): void {
    const choose = <T>(choices: readonly T[]): T =>
      choices[Math.floor(Math.random() * choices.length)];
    const manifest = this.assets.manifest();
    const job = choose(this.jobs.filter(({ id }) => !this.locked(id))).id;
    const gender = choose(['m', 'f'] as const);
    const hair = choose(hairChoices(manifest, gender).slice(0, 30));
    const next = { gender, hair, hairColor: 0, cloth: 0 };
    this.error.set('');
    this.lockedJobError.set(null);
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

  protected submit(event: Event): void {
    event.preventDefault();
    const name = this.name();
    const error = characterNameError(name, this.characters());
    this.lockedJobError.set(null);
    this.error.set(error ? nameErrors[error] : '');
    if (error || this.locked(this.job()) || this.busy() || this.assetError()) return;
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
