import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { JOB_LEVEL_CAP } from '@game/characters';
import { getFirstJobs, getJob, getSecondJobs, JobId, jobTranslationKey, type JobDef } from '@game/jobs';
import { chestItemsByGroup } from '@game/items';
import { chestItemEffectRange } from '@web/ui/run-item';
import { DEITY_WIKI_MAX_RANK, deityEffectTexts } from '@web/ui/skill';
import { getJobSkillPool, getSkill, getJobTalents } from '@game/skills';
import { AssetManifestService, resolveAssetUrl } from '@web/adapters/assets';
import { localeKeySegment, TranslatePipe, TranslateService } from '@web/adapters/locale';
import { WikiSliderComponent } from './wiki-slider.component';

const SCALING_LABELS = {
  melee: 'wiki.jobScaling.melee',
  ranged: 'wiki.jobScaling.ranged',
  magic: 'wiki.jobScaling.magic',
} as const;
const FIRST_JOBS = getFirstJobs().filter(({ tier }) => tier !== 'extended');
const SECOND_JOBS = FIRST_JOBS.flatMap((job) => getSecondJobs(job.id));

function ownSkillIds(job: JobDef): readonly string[] {
  if (job.rank === 1) return getJobSkillPool(job.id);
  return [...new Set(getJobTalents(job.id).flatMap(({ learn }) => learn ? [learn] : []))];
}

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
  protected readonly jobName = jobTranslationKey;
  protected readonly keySegment = localeKeySegment;
  protected readonly rank = signal(1);
  protected readonly rankSlider = { id: 'wk-deity-rank', labelKey: 'wiki.guide.rank', min: 1, max: DEITY_WIKI_MAX_RANK };
  protected readonly promotionArgs = { 0: JOB_LEVEL_CAP[1], 1: JOB_LEVEL_CAP[2] };
  protected readonly first = FIRST_JOBS.map((job) => jobCard(job));
  protected readonly second = SECOND_JOBS.flatMap((job) => job.femaleNameKey ? [jobCard(job), jobCard(job, 'f')] : [jobCard(job)]);
  protected readonly deityJobs = [...this.first, ...this.second].filter(({ key, job }) =>
    key !== 'dancer' && ownSkillIds(job).some((id) => deityEffectTexts(id, 1).length));
  protected readonly artifacts = chestItemsByGroup('deity');
  protected readonly jobGroups = [
    { label: 'wiki.guide.label1stJobs', cards: this.first },
    { label: 'wiki.guide.label2ndJobs', cards: this.second },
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
        { label: 'wiki.guide.hp', value: job.hp, maximum: this.maximumHp },
        { label: 'wiki.guide.speed', value: job.speed, maximum: 180 },
        { label: 'wiki.guide.armor', value: job.armor, maximum: 2 },
      ],
    };
  });
  protected readonly deityDetail = computed(() => {
    const selected = this.deityJobs.find(({ key }) => key === this.selectedDeityJob()) ?? this.deityJobs[0];
    const base = selected.job.base ? getJob(selected.job.base) : undefined;
    const skills = ownSkillIds(selected.job).flatMap((id) => {
      const skill = getSkill(id);
      const effects = deityEffectTexts(id, this.rank(), (key, args) => this.i18n.translate(key, args));
      return skill && effects.length ? [{ skill, effects }] : [];
    });
    return {
      ...selected, skills, base,
      inheritedArgs: { 0: base ? this.i18n.translate(jobTranslationKey(base)) : '', 1: this.i18n.translate(selected.name) },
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
