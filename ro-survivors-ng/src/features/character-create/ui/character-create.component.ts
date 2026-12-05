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
} from '@entities/character';
import type {
  CharacterDraft,
  CharacterJobId,
  CharacterLook,
  CharacterV1,
  PrimaryStat,
} from '@entities/character';
import { getJob } from '@entities/job';
import { AssetManifestService, getDyeDefinitions } from '@shared/lib/assets';
import { TranslatePipe } from '@shared/lib/i18n';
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

@Component({
  selector: 'app-character-create',
  imports: [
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
  private readonly destroy = inject(DestroyRef);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly jobs = CHARACTER_JOB_REFERENCES.filter((entry) => entry.rank === 1);
  protected readonly job = signal<CharacterJobId>('swordsman');
  protected readonly look = signal<CharacterLook>(DEFAULT_CHARACTER_LOOK);
  protected readonly stats = signal(initialStats());
  protected readonly name = signal('');
  protected readonly error = signal('');
  protected readonly direction = signal(0);
  protected readonly actionIndex = signal(0);
  protected readonly action = computed(() => actions[this.actionIndex()]);
  protected readonly primaryStats = PRIMARY_STATS;
  protected readonly statPoints = computed(() => remainingStatPoints(1, this.stats()));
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

  protected locked(job: CharacterJobId): boolean {
    return this.jobs.some(
      (entry) => entry.id === job && entry.tier === 'extended' && !this.unlocks().includes(job),
    );
  }

  protected chooseJob(job: CharacterJobId): void {
    if (this.locked(job)) return;
    this.job.set(job);
    this.updateLook(this.look());
  }

  protected updateLook(look: CharacterLook): void {
    this.look.set(normalizeDraftLook(look, this.assets.manifest(), this.job(), this.dyes()));
  }

  protected stepHair(step: number): void {
    const look = this.look();
    const choices = hairChoices(this.assets.manifest(), look.gender);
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

  protected canRaise(stat: PrimaryStat): boolean {
    return canRaiseStat(1, this.stats(), stat);
  }

  protected changeStat(stat: PrimaryStat, step: -1 | 1): void {
    if (step === 1 ? !this.canRaise(stat) : this.stats()[stat] <= 1) return;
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
