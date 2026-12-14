import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { JOB_LEVEL_CAP } from '@game/characters';
import { getFirstJobs, getJob, getSecondJobs, JobId, jobTranslationKey, type JobDef } from '@game/jobs';
import { jobSkillIds, getSkill } from '@game/skills';
import { AssetManifestService, resolveAssetUrl } from '@web/adapters/assets';
import { localeKeySegment, TranslatePipe } from '@web/adapters/locale';

const SCALING_LABELS = {
  melee: 'wiki.jobScaling.melee',
  ranged: 'wiki.jobScaling.ranged',
  magic: 'wiki.jobScaling.magic',
} as const;
const FIRST_JOBS = getFirstJobs().filter(({ tier }) => tier !== 'extended');
const SECOND_JOBS = FIRST_JOBS.flatMap((job) => getSecondJobs(job.id));


const WikiJobKey = { ...JobId, Dancer: 'dancer' } as const;

/** 百科用女性詩人別名區分頁籤，沿用原職業 ID。 */
type WikiJobKey = (typeof WikiJobKey)[keyof typeof WikiJobKey];

/** 整理職業圖示、名稱和說明，供百科頁籤共用。 */
function jobCard(job: JobDef, gender: 'm' | 'f' = 'm') {
  const name = jobTranslationKey(job, gender === 'f' && job.femaleNameKey ? 'femaleName' : 'name');
  const key: WikiJobKey = gender === 'f' ? WikiJobKey.Dancer : job.id;
  const icon = job.rank === 2 ? 'job_' + key : getSkill(job.start)?.icon;
  const desc = gender === 'f'
    ? 'wiki.guide.forFemaleCharactersWhipDancesThatEmpowerYouAn'
    : job.femaleNameKey
      ? 'wiki.guide.forMaleCharactersSongsPlayedOnAnInstrumentTha'
      : jobTranslationKey(job, 'description');
  return { job, name, key, icon, desc, scaling: SCALING_LABELS[job.scaling] };
}

/** 呈現百科中的職業資料與技能說明。 */
@Component({
  selector: 'ro-wiki-jobs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RouterLink],
  templateUrl: './wiki-jobs.component.html',
  styleUrl: './wiki-jobs.component.css',
})
export class WikiJobsComponent {
  private readonly assets = inject(AssetManifestService);

  readonly leave = output<void>();
  protected readonly selectedJob = signal<WikiJobKey>(JobId.Swordsman);
  protected readonly jobName = jobTranslationKey;
  protected readonly keySegment = localeKeySegment;
  protected readonly promotionArgs = { 0: JOB_LEVEL_CAP[1], 1: JOB_LEVEL_CAP[2] };
  protected readonly first = FIRST_JOBS.map((job) => jobCard(job));
  protected readonly second = SECOND_JOBS.flatMap((job) => job.femaleNameKey ? [jobCard(job), jobCard(job, 'f')] : [jobCard(job)]);
  protected readonly jobGroups = [
    { label: 'wiki.guide.label1stJobs', cards: this.first },
    { label: 'wiki.guide.label2ndJobs', cards: this.second },
  ];
  protected readonly maximumHp = Math.max(...[...FIRST_JOBS, ...SECOND_JOBS].map(({ hp }) => hp));
  protected readonly jobsDetail = computed(() => {
    const selected = [...this.first, ...this.second].find(({ key }) => key === this.selectedJob()) ?? this.first[0];
    const job = selected.job;
    const base = job.base ? getJob(job.base) : undefined;
    const skills = [...new Set([...(base ? jobSkillIds(base.id) : []), ...jobSkillIds(job.id)])]
      .flatMap((id) => getSkill(id) ?? []);
    return {
      ...selected, skills, base, start: getSkill(job.start), promotions: getSecondJobs(job.id),
      bars: [
        { label: 'wiki.guide.hp', value: job.hp, maximum: this.maximumHp },
        { label: 'wiki.guide.speed', value: job.speed, maximum: 180 },
        { label: 'wiki.guide.armor', value: job.armor, maximum: 2 },
      ],
    };
  });
  protected asset(path: string): string {
    return resolveAssetUrl(path, this.assets.base());
  }
}
