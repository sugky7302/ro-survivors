import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, output, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { isPlayableJob, JOB_LEVEL_CAP } from '@game/characters';
import { getFirstJobs, getJob, getSecondJobs, JobId, jobTranslationKey, type JobDef } from '@game/jobs';
import { getSkill } from '@game/skills';
import { getMonster } from '@game/monsters';
import { getStageById } from '@game/stages';
import { AssetManifestService, officialTalentIconSource, resolveAssetUrl, resolveManifestIconUrl } from '@web/adapters/assets';
import { localeKeySegment, TranslatePipe } from '@web/adapters/locale';
import { QUALITY_ORDER } from '@web/shared/quality-colors';
import { RoButtonDirective, RoItemIconDirective } from '@web/ui/controls';
import { listTalentAtlas, type WikiJobKey } from '../model/wiki-atlas';
import type { WikiSectionId } from '../model/wiki.catalog';
import { WikiSkillsComponent } from './wiki-skills.component';

const SCALING_LABELS = {
  melee: 'wiki.jobScaling.melee',
  ranged: 'wiki.jobScaling.ranged',
  magic: 'wiki.jobScaling.magic',
} as const;
const FIRST_JOBS = getFirstJobs();
const SECOND_JOBS = FIRST_JOBS.flatMap((job) => getSecondJobs(job.id));
const talentGroups = listTalentAtlas();

/** 整理職業圖示、名稱和說明，供百科頁籤共用。 */
function jobCard(job: JobDef, gender: 'm' | 'f' = 'm') {
  const name = jobTranslationKey(job, gender === 'f' && job.femaleNameKey ? 'femaleName' : 'name');
  const key: WikiJobKey = gender === 'f' ? 'dancer' : job.id;
  const icon = job.rank === 2 ? 'job_' + key : getSkill(job.start)?.icon;
  const desc = gender === 'f'
    ? 'wiki.guide.forFemaleCharactersWhipDancesThatEmpowerYouAn'
    : job.femaleNameKey
      ? 'wiki.guide.forMaleCharactersSongsPlayedOnAnInstrumentTha'
      : jobTranslationKey(job, 'description');
  return { job, name, key, icon, desc, scaling: SCALING_LABELS[job.scaling], playable: isPlayableJob(job.id) };
}

/** 呈現百科中的職業資料與技能說明。 */
@Component({
  selector: 'ro-wiki-jobs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, TranslatePipe, RoButtonDirective, RoItemIconDirective, WikiSkillsComponent],
  templateUrl: './wiki-jobs.component.html',
  styleUrl: './wiki-jobs.component.css',
})
export class WikiJobsComponent {
  private readonly assets = inject(AssetManifestService);

  readonly selectedJob = input<WikiJobKey>(JobId.Swordsman);
  readonly chapter = input<WikiSectionId>('jobs');
  readonly canOpenCharacter = input(false);
  readonly jobChange = output<WikiJobKey>();
  readonly calculator = output<JobId>();
  readonly characterJob = output<JobId>();
  protected readonly tiers = QUALITY_ORDER;
  private readonly compactScreen = signal(false);
  protected readonly talentPreviewCount = computed(() => this.compactScreen() ? 3 : 5);
  protected readonly promotionGate = getStageById('prt_castle', false);
  protected readonly promotionMvpName = (() => {
    const previous = this.promotionGate?.prerequisiteStageId;
    const mvp = previous && getStageById(previous, false)?.mvp.id;
    return mvp ? getMonster(mvp)?.name : undefined;
  })();
  protected readonly jobName = jobTranslationKey;
  protected readonly keySegment = localeKeySegment;
  protected readonly promotionArgs = { 0: JOB_LEVEL_CAP[1], 1: JOB_LEVEL_CAP[2] };
  protected readonly first = FIRST_JOBS.map((job) => jobCard(job));
  protected readonly second = SECOND_JOBS.flatMap((job) => job.femaleNameKey ? [jobCard(job), jobCard(job, 'f')] : [jobCard(job)]);
  protected readonly jobGroups = [
    { label: 'wiki.guide.label1stJobs', cards: this.first },
    { label: 'wiki.guide.label2ndJobs', cards: this.second },
  ];
  protected readonly jobsDetail = computed(() => {
    const selected = [...this.first, ...this.second].find(({ key }) => key === this.selectedJob()) ?? this.first[0];
    const job = selected.job;
    const base = job.base ? getJob(job.base) : undefined;
    return {
      ...selected, base, start: getSkill(job.start), promotions: getSecondJobs(job.id),
      talents: talentGroups.find(group => group.jobId === job.id)?.talents ?? [],
      stats: [
        { label: 'wiki.guide.hp', value: job.hp },
        { label: 'wiki.guide.speed', value: job.speed },
        { label: 'wiki.guide.armor', value: job.armor },
      ],
    };
  });

  /** 依目前視窗寬度調整天賦摘要列數；完整圖鑑仍可展開。 */
  constructor() {
    if (typeof matchMedia !== 'function') return;
    const media = matchMedia('(max-width: 720px)');
    this.compactScreen.set(media.matches);
    const onChange = (event: MediaQueryListEvent) => this.compactScreen.set(event.matches);
    media.addEventListener('change', onChange);
    inject(DestroyRef).onDestroy(() => media.removeEventListener('change', onChange));
  }

  /** 驗證職業選單的值，並保留女性別名所用的檢視鍵。 */
  protected chooseJob(value: string): void {
    const card = [...this.first, ...this.second].find(({ key }) => key === value);
    if (card) this.jobChange.emit(card.key);
  }

  /** 使用已載入的素材索引解析天賦圖示。 */
  protected talentIcon(id: string, icon?: string): string | null {
    const manifest = this.assets.manifest();
    return officialTalentIconSource(id) ?? (icon && manifest ? resolveManifestIconUrl(manifest, icon) : null);
  }

  /** 從百科共用素材根目錄解析職業圖示。 */

  protected asset(path: string): string {
    return resolveAssetUrl(path, this.assets.base());
  }
}
