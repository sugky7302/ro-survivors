import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { JOB_LEVEL_CAP } from '@entities/character';
import { getFirstJobs, getJob, getSecondJobs, JobId, type JobDef } from '@entities/job';
import { chestItemsByGroup, chestItemEffectRange } from '@entities/run-item';
import { DEITY_WIKI_MAX_RANK, deityEffectTexts, getJobSkillPool, getSkill } from '@entities/skill';
import { getJobTalents } from '@entities/talent';
import { AssetManifestService, resolveAssetUrl } from '@shared/lib/assets';
import { TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { WikiSliderComponent } from './wiki-slider.component';

const SCALING_LABELS = {
  melee: 'Cuerpo a cuerpo · STR',
  ranged: 'A distancia · DEX',
  magic: 'Mágico · INT',
} as const;
const FIRST_JOBS = getFirstJobs().filter(({ tier }) => tier !== 'extended');
const SECOND_JOBS = FIRST_JOBS.flatMap((job) => getSecondJobs(job.id));

function ownSkillIds(job: JobDef): readonly string[] {
  if (job.rank === 1) return getJobSkillPool(job.id);
  return [...new Set(getJobTalents(job.id).flatMap(({ learn }) => learn ? [learn] : []))];
}

/** 百科用女性詩人別名區分頁籤，沿用原職業 ID。 */
type WikiJobKey = JobId | 'dancer';

function jobCard(job: JobDef, gender: 'm' | 'f' = 'm') {
  const name = gender === 'f' ? job.nameF ?? job.name : job.name;
  const key: WikiJobKey = gender === 'f' ? 'dancer' : job.id;
  const icon = job.rank === 2 ? 'job_' + key : getSkill(job.start)?.icon;
  const desc = gender === 'f'
    ? 'Con personaje chica. Danzas con látigo que te refuerzan y desconciertan a la horda. Comparte skills y árboles con el Bard.'
    : job.nameF
      ? 'Con personaje chico. Canciones con instrumento que te refuerzan y desconciertan a la horda. Comparte skills y árboles con la Dancer.'
      : job.desc;
  return { job, name, key, icon, desc, scaling: SCALING_LABELS[job.scaling] };
}

@Component({
  selector: 'ro-wiki-jobs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RouterLink, WikiSliderComponent],
  templateUrl: './wiki-jobs.component.html',
  styleUrl: './wiki-jobs.component.css',
})
export class WikiJobsComponent {
  private readonly assets = inject(AssetManifestService);
  private readonly i18n = inject(TranslateService);

  readonly section = input.required<'jobs' | 'deity'>();
  readonly leave = output<void>();
  protected readonly selectedJob = signal<WikiJobKey>(JobId.Swordsman);
  protected readonly selectedDeityJob = signal<WikiJobKey>(JobId.Swordsman);
  protected readonly rank = signal(1);
  protected readonly rankSlider = { id: 'wk-deity-rank', labelKey: 'Rango', min: 1, max: DEITY_WIKI_MAX_RANK };
  protected readonly promotionArgs = { 0: JOB_LEVEL_CAP[1], 1: JOB_LEVEL_CAP[2] };
  protected readonly first = FIRST_JOBS.map((job) => jobCard(job));
  protected readonly second = SECOND_JOBS.flatMap((job) => job.nameF ? [jobCard(job), jobCard(job, 'f')] : [jobCard(job)]);
  protected readonly deityJobs = [...this.first, ...this.second].filter(({ key, job }) =>
    key !== 'dancer' && ownSkillIds(job).some((id) => deityEffectTexts(id, 1).length));
  protected readonly artifacts = chestItemsByGroup('deity');
  protected readonly jobGroups = [
    { label: '1st jobs', cards: this.first },
    { label: '2nd jobs', cards: this.second },
  ];
  protected readonly maximumHp = Math.max(...[...FIRST_JOBS, ...SECOND_JOBS].map(({ hp }) => hp));
  protected readonly jobsDetail = computed(() => {
    const selected = [...this.first, ...this.second].find(({ key }) => key === this.selectedJob()) ?? this.first[0];
    const job = selected.job;
    const base = job.base ? getJob(job.base) : undefined;
    const skills = [...new Set([...(base ? ownSkillIds(base) : []), ...ownSkillIds(job)])]
      .flatMap((id) => getSkill(id) ?? []);
    return {
      ...selected, skills, base, start: getSkill(job.start), promotions: getSecondJobs(job.id),
      bars: [
        { label: 'Vida', value: job.hp, maximum: this.maximumHp },
        { label: 'Velocidad', value: job.speed, maximum: 180 },
        { label: 'Armadura', value: job.armor, maximum: 2 },
      ],
    };
  });
  protected readonly deityDetail = computed(() => {
    const selected = this.deityJobs.find(({ key }) => key === this.selectedDeityJob()) ?? this.deityJobs[0];
    const base = selected.job.base ? getJob(selected.job.base) : undefined;
    const skills = ownSkillIds(selected.job).flatMap((id) => {
      const skill = getSkill(id);
      const effects = deityEffectTexts(id, this.rank(), (key) => this.i18n.translate(key));
      return skill && effects.length ? [{ skill, effects }] : [];
    });
    return {
      ...selected, skills, base,
      inheritedArgs: { 0: base ? this.i18n.translate(base.name) : '', 1: this.i18n.translate(selected.name) },
    };
  });

  protected asset(path: string): string {
    return resolveAssetUrl(path, this.assets.base());
  }

  /** 以介面語系顯示道具的效果範圍。 */
  protected formatEffects(effects: Parameters<typeof chestItemEffectRange>[0]): string {
    return chestItemEffectRange(effects, (key, args) => this.i18n.translate(key, args), this.i18n.locale());
  }
}
