/**
 * 獨立全職業天賦池模擬器頁面（對應路由 'talents' 與原作 talents.html）。
 * 純記憶體 50 點試算，不載入 3D 引擎、不修改角色存檔；支援 #<jobId> / ?job=<jobId> 網址分享與多語系切換。
 */

import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Location } from '@angular/common';
import { isPlayableJob } from '@game/characters';
import type { WikiReturn } from '@web/ui/wiki';
import { combineLatest } from 'rxjs';
import {
  getFirstJobs, getJob, jobTranslationKey, getSecondJobs, getStartSkill, isSecondJob, type JobDef,
} from '@game/jobs';
import {
  getSkill, skillTooltipDescription, type SkillDef, TALENT_JOB_META,
  getJobTalents,
} from '@game/skills';
import { SkillTooltipDirective, type SkillTooltipData } from '@web/ui/skill';
import { RoButtonDirective, RoItemIconDirective } from '@web/ui/controls';
import { TalentTreeBoardComponent } from '@web/ui/talent-tree';
import { AssetManifestService, resolveManifestIconUrl } from '@web/adapters/assets';
import { TranslatePipe, TranslateService, localeKeySegment, localeOptions, type Locale } from '@web/adapters/locale';
import {
  CALCULATOR_MAX_JOB_LEVEL,
  createTalentCalculatorStore,
} from '../model/talent-calculator.store';

/** 在試算職業選單中把一轉與它的二轉放在一起。 */
interface JobLineVm {
  readonly first: JobDef;
  readonly seconds: readonly JobDef[];
  readonly jobs: readonly JobDef[];
}

/** 提供獨立的天賦試算。分享網址只指定職業，不寫回角色。 */
@Component({
  selector: 'ro-talent-calculator-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TalentTreeBoardComponent, TranslatePipe, SkillTooltipDirective, RoButtonDirective, RoItemIconDirective],
  template: `
    <div class="calc-shell">
      <main class="calc-main">
        <header class="calc-header">
          <h1>{{ 'talent.calculator.heading' | translate }}</h1>
          <div class="lang-switch" role="group" [attr.aria-label]="'global.language' | translate">
            @for (opt of languages; track opt.id) {
              <button
                type="button"
                [class.active]="currentLocale() === opt.id"
                (click)="selectLocale(opt.id)"
              >
                {{ opt.label }}
              </button>
            }
          </div>
          <a class="home-link" routerLink="/">{{ 'talent.calculator.play' | translate }}</a>
        </header>

        <article class="calc-article">
          <p class="lead">
            {{
              'talent.calculator.introduction'
                | translate
            }}
          </p>

          <p class="calc-readonly">{{ 'talent.calculator.readOnly' | translate }}</p>
          @if (wikiReturn; as source) {
            <button type="button" roButton size="small" (click)="returnToWiki(source)">
              {{ 'talent.calculator.returnWiki' | translate }}
            </button>
          }
          <select #mobileJob class="calc-mobile-job" [attr.aria-label]="'talent.panel.selectJob' | translate"
            (change)="selectJob(mobileJob.value)">
            @for (line of jobLines; track line.first.id) {
              <optgroup [label]="jobDisplayName(line.first)">
                @for (job of line.jobs; track job.id) {
                  <option [value]="job.id" [selected]="store.selectedJobId() === job.id">{{ jobDisplayName(job) }}</option>
                }
              </optgroup>
            }
          </select>
          <section class="jobs-grid" id="jobs">
            @for (line of jobLines; track line.first.id) {
              <div class="line">
                <button
                  type="button"
                  class="job first"
                  [class.active]="store.selectedJobId() === line.first.id"
                  [attr.data-job]="line.first.id"
                  (click)="selectJob(line.first.id)"
                >
                  @if (jobIconUrl(line.first); as ico) {
                    <img [src]="ico" alt="" />
                  }
                  <span>{{ jobDisplayName(line.first) }}</span>
                </button>

                <div class="seconds">
                  @for (sec of line.seconds; track sec.id) {
                    <button
                      type="button"
                      class="job"
                      [class.active]="store.selectedJobId() === sec.id"
                      [attr.data-job]="sec.id"
                      (click)="selectJob(sec.id)"
                    >
                      @if (jobIconUrl(sec); as ico) {
                        <img [src]="ico" alt="" />
                      }
                      <span>{{ jobDisplayName(sec) }}</span>
                    </button>
                  } @empty {
                    <span class="none">{{ 'talent.calculator.noNdJobYet' | translate }}</span>
                  }
                </div>
              </div>
            }
          </section>

          @if (selectedJob(); as job) {
            <section class="job-section">
              <div class="jobhead">
                @if (jobIconUrl(job); as ico) {
                  <img [src]="ico" alt="" />
                }
                <h2>{{ jobDisplayName(job) }}</h2>
                <span class="tag">
                  {{ (isSecond() ? 'job.rank.second' : 'job.rank.first') | translate }}
                </span>
                @if (!isPlayableJob(job.id)) {
                  <span class="tag dev">{{ 'talent.calculator.inDevelopment' | translate }}</span>
                }
              </div>

              <p class="jobdesc">{{ jobDescriptionKey(job) | translate }}</p>

              <div class="rule">
                @if (isSecond()) {
                  <span
                    [innerHTML]="'talent.calculator.secondJobHint' | translate: { base: baseJobName() }"
                  ></span>
                } @else {
                  {{
                    'talent.calculator.firstJobHint'
                      | translate
                  }}
                }
              </div>

              @if (jobSkills().length > 0) {
                <div class="skills-row">
                  <span>
                    {{ (isSecond() ? 'talent.calculator.skillsItsBranchesTeach' : 'talent.calculator.skills') | translate }}
                  </span>
                  @for (skill of jobSkills(); track skill.id) {
                    <button
                      type="button"
                      class="skill-btn"
                      [attr.aria-label]="skillNameKey(skill.id) | translate"
                      [roSkillTooltip]="skillTooltip(skill.id)"
                      [tooltipOpenOnClick]="true"
                    >
                      @if (skillIconUrl(skill); as sIco) {
                        <img [roItemIcon]="sIco" alt="" />
                      } @else {
                        <span>{{ (skillNameKey(skill.id) | translate).slice(0, 2) }}</span>
                      }
                    </button>
                  }
                </div>


              }

              <div class="calc-bar">
                <b>
                  {{
                    'talent.calculator.points'
                      | translate: { n: store.spentPoints(), max: maxJobLevel }
                  }}
                  · {{ 'talent.panel.available' | translate: { n: maxJobLevel - store.spentPoints() } }}
                </b>
                <span class="mode-group">
                  <button
                    type="button"
                    [class.active]="store.mode() === 'add'"
                    (click)="store.setMode('add')"
                  >
                    {{ 'talent.calculator.addPoints' | translate }}
                  </button>
                  <button
                    type="button"
                    [class.active]="store.mode() === 'remove'"
                    (click)="store.setMode('remove')"
                  >
                    {{ 'talent.calculator.removePoints' | translate }}
                  </button>
                </span>
                <button
                  type="button"
                  class="reset-btn"
                  [disabled]="store.spentPoints() === 0"
                  (click)="store.resetCurrentJob()"
                >
                  {{ 'talent.actions.reset' | translate }}
                </button>
                <span class="muted">
                  {{
                    'talent.calculator.editHint'
                      | translate
                  }}
                </span>
              </div>

              <ro-talent-tree-board
                [treeJobId]="store.selectedJobId()"
                [currentJobId]="store.selectedJobId()"
                [jobLevel]="maxJobLevel"
                [allocations]="store.currentAllocations()"
                [mode]="store.mode()"
                (nodeAllocate)="store.allocate($event)"
                (nodeDeallocate)="store.deallocate($event)"
              />

            </section>
          }

          <footer class="calc-foot">
            <a routerLink="/">{{ 'talent.calculator.backToTheGame' | translate }}</a>
          </footer>
        </article>
      </main>
    </div>
  `,
  styles: `
    .calc-mobile-job { display: none; }
    .calc-readonly { padding: 8px 10px; border-radius: 10px; background: var(--ro-panel-2); color: var(--ro-blue-3); }
    @media (max-width: 720px) {
      .calc-mobile-job {
        display: block; color: var(--ro-text); background: var(--ro-surface); font: inherit;
        border: 1px solid var(--ro-line); border-radius: 10px; padding: 8px; margin-block: 10px;
      }
      .calc-article .jobs-grid { display: none; }
    }

    .calc-shell {
      min-height: 100vh;
      padding: 20px 14px 44px;
      background:
        radial-gradient(ellipse 80% 50% at 50% 0%, light-dark(rgba(255, 255, 255, 0.6), color-mix(in srgb, var(--ro-surface) 60%, transparent)), transparent 70%),
        var(--ro-menu-backdrop);
    }

    .calc-main {
      max-width: 1180px;
      margin: 0 auto;
      background: linear-gradient(180deg, light-dark(#fdfdff, var(--ro-surface)), var(--ro-panel) 60%, light-dark(#eef2fa, var(--ro-panel-2)));
      border: 1px solid var(--ro-border);
      border-radius: 14px;
      box-shadow: 0 18px 50px rgba(36, 65, 142, 0.3);
      overflow: hidden;
    }

    .calc-header {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      padding: 14px 20px;
      color: #fff;
      background: linear-gradient(180deg, #97b1e6 0%, #7d9ad6 45%, #5f7fc0 55%, #3a559a 100%);
    }

    .calc-header h1 {
      margin: 0;
      flex: 1;
      font-size: 20px;
      font-weight: 900;
      text-shadow: 0 1px 0 #2f4a8a;
    }

    .lang-switch {
      display: flex;
      gap: 3px;
      padding: 3px;
      border-radius: 999px;
      background: light-dark(rgba(255, 255, 255, 0.92), color-mix(in srgb, var(--ro-surface) 92%, transparent));
    }

    .lang-switch button {
      border: 0;
      background: none;
      font: inherit;
      font-weight: 900;
      font-size: 12px;
      color: var(--ro-muted);
      padding: 3px 9px;
      border-radius: 999px;
      cursor: pointer;
    }

    .lang-switch button.active {
      background: var(--ro-blue-fill);
      color: #fff;
    }

    .home-link {
      color: #fff;
      font-weight: 900;
      text-decoration: none;
      font-size: 14px;
      padding: 4px 12px;
      border-radius: 999px;
      background: light-dark(rgba(255, 255, 255, 0.22), color-mix(in srgb, var(--ro-surface) 22%, transparent));
    }

    .home-link:hover {
      background: light-dark(rgba(255, 255, 255, 0.34), color-mix(in srgb, var(--ro-surface) 34%, transparent));
    }

    .calc-article {
      padding: 14px 20px 24px;
    }

    .lead {
      margin: 4px 0 14px;
      color: var(--ro-muted);
      font-size: var(--fs-sm);
    }

    .jobs-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
      gap: 8px;
      margin-bottom: 16px;
    }

    .line {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 3px;
      padding: 6px;
      border-radius: 12px;
      background: var(--ro-surface);
      border: 1px solid var(--ro-line);
    }

    .seconds {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 3px;
      min-height: 30px;
      padding-left: 12px;
      border-left: 2px solid var(--ro-line);
      margin-left: 14px;
    }

    .none {
      font-size: 12px;
      color: var(--ro-muted);
      padding: 0 6px;
    }

    .job {
      height: 30px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      border: 1px solid transparent;
      background: none;
      font: inherit;
      font-weight: 800;
      font-size: 13px;
      color: var(--ro-text);
      padding: 2px 9px 2px 4px;
      border-radius: 999px;
      cursor: pointer;
    }

    .job.first {
      font-weight: 900;
      color: var(--ro-blue-3);
    }

    .job img {
      width: 22px;
      height: 22px;
      image-rendering: pixelated;
      object-fit: contain;
    }

    .job:hover:not(.active) {
      background: var(--ro-panel-2);
    }

    .job.active {
      background: var(--ro-blue-fill);
      color: #fff;
      border-color: var(--ro-blue-3);
    }

    .jobhead {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
      margin: 4px 0 6px;
    }

    .jobhead img {
      width: 30px;
      height: 30px;
      image-rendering: pixelated;
    }

    .jobhead h2 {
      margin: 0;
      font-size: 20px;
      font-weight: 900;
      color: var(--ro-blue-3);
    }

    .tag {
      font-size: 12px;
      font-weight: 900;
      padding: 1px 9px;
      border-radius: 999px;
      background: var(--ro-panel-2);
      border: 1px solid var(--ro-line);
      color: var(--ro-muted);
    }

    .tag.dev {
      background: light-dark(#fff4dd, var(--ro-warm-panel));
      border-color: light-dark(#e8c98a, var(--ro-border));
      color: light-dark(#8a5a00, #f2cb8d);
    }

    .jobdesc {
      margin: 0 0 6px;
      font-size: var(--fs-sm);
    }

    .rule {
      margin: 6px 0 10px;
      padding: 8px 12px;
      border-radius: 10px;
      background: var(--ro-panel-2);
      border: 1px solid var(--ro-line);
      font-size: var(--fs-sm);
    }

    .skills-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      margin: 6px 0 10px;
    }

    .skills-row > span {
      font-weight: 900;
      color: var(--ro-muted);
      font-size: 13px;
      margin-right: 4px;
    }

    .skill-btn {
      width: 34px;
      height: 34px;
      padding: 3px;
      border-radius: 8px;
      background: var(--ro-surface);
      border: 1px solid var(--ro-line);
      cursor: help;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 11px;
      font-weight: 800;
    }

    .skill-btn.active,
    .skill-btn:hover {
      border-color: var(--ro-blue-2);
    }

    .skill-btn img {
      width: 100%;
      height: 100%;
      image-rendering: pixelated;
      object-fit: contain;
    }

    .calc-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin: 0 0 10px;
    }

    .calc-bar > b {
      font-weight: 900;
      color: var(--ro-blue-3);
    }

    .mode-group {
      display: inline-flex;
      gap: 2px;
      padding: 2px;
      border-radius: 999px;
      background: var(--ro-panel-2);
    }

    .mode-group button,
    .reset-btn {
      border: 1px solid var(--ro-line);
      background: var(--ro-surface);
      font: inherit;
      font-weight: 900;
      font-size: 13px;
      color: var(--ro-blue-2);
      padding: 2px 12px;
      border-radius: 999px;
      cursor: pointer;
    }

    .mode-group button {
      border: 0;
      background: none;
    }

    .mode-group button.active {
      background: var(--ro-blue-fill);
      color: #fff;
    }

    .reset-btn:disabled {
      opacity: 0.45;
      cursor: default;
    }

    .muted {
      color: var(--ro-muted);
      font-size: 13px;
    }

    .calc-foot {
      margin-top: 18px;
      font-size: 13px;
      color: var(--ro-muted);
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
    }

    .calc-foot a {
      color: var(--ro-blue-2);
      font-weight: 800;
    }
  `,
})
/** 試算各職業的卡片解鎖與剩餘預算，不寫入角色存檔。 */
export class TalentCalculatorPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  protected readonly wikiReturn = (this.location.getState() as { wikiReturn?: WikiReturn } | null)?.wikiReturn
    ?? this.router.currentNavigation()?.extras.state?.['wikiReturn'] as WikiReturn | undefined;
  protected readonly isPlayableJob = isPlayableJob;
  private readonly i18n = inject(TranslateService);
  private readonly manifestService = inject(AssetManifestService);

  readonly store = createTalentCalculatorStore('swordsman');
  readonly maxJobLevel = CALCULATOR_MAX_JOB_LEVEL;

  readonly languages = localeOptions.map((opt) => ({
    id: opt.id,
    label: opt.id === 'zh-TW' ? '中文' : opt.id.toUpperCase(),
  }));

  readonly jobLines: readonly JobLineVm[] = getFirstJobs().map(first => {
    const seconds = getSecondJobs(first.id);
    return { first, seconds, jobs: [first, ...seconds] };
  });

  readonly currentLocale = computed(() => this.i18n.locale());

  readonly selectedJob = computed<JobDef | undefined>(() =>
    getJob(this.store.selectedJobId()),
  );

  readonly isSecond = computed<boolean>(() => {
    const job = this.selectedJob();
    return !!job && isSecondJob(job.id);
  });

  readonly baseJobName = computed<string>(() => {
    const job = this.selectedJob();
    const base = job?.base ? getJob(job.base) : undefined;
    return base ? this.i18n.t(jobTranslationKey(base)) : '';
  });

  readonly jobSkills = computed<readonly SkillDef[]>(() => {
    const job = this.selectedJob();
    if (!job) return [];
    const ids = new Set<string>();
    const startSkill = getStartSkill(job.id);
    if (startSkill) ids.add(startSkill);
    for (const node of getJobTalents(job.id)) {
      if (node.learn) ids.add(node.learn);
    }
    const list: SkillDef[] = [];
    for (const id of ids) {
      const sk = getSkill(id);
      if (sk) list.push(sk);
    }
    return list;
  });

  /** 依網址預選職業，兼容 fragment 及既有查詢參數。 */
  ngOnInit(): void {
    void this.manifestService.load().catch(() => {});
    combineLatest([this.route.fragment, this.route.queryParamMap])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([fragment, query]) => {
        const job = (fragment || query.get('job') || '').toLowerCase();
        if (!Object.hasOwn(TALENT_JOB_META, job)) return;
        this.store.selectJob(job);
      });
  }

  /** 回到開啟試算的頁面並交還百科查詢。 */
  protected returnToWiki(source: WikiReturn): void {
    void this.router.navigateByUrl(source.url, { state: { wikiVisit: source.visit, wikiCharacterJob: source.characterJob }, replaceUrl: true });
  }

  /** 切換獨立試算配置，保留網址中可分享的職業參照。 */
  selectJob(jobId: string): void {
    if (!Object.hasOwn(TALENT_JOB_META, jobId)) return;
    this.store.selectJob(jobId);
    if (typeof window !== 'undefined' && typeof history !== 'undefined') {
      try {
        history.replaceState(history.state, '', `#${jobId}`);
      } catch {
        // 測試或受限環境忽略 history.replaceState 失敗
      }
    }
  }

  selectLocale(locale: Locale): void {
    void this.i18n.setLocale(locale);
  }

  /** 取得目前職業的介紹 key。 */
  protected jobDescriptionKey(job: JobDef): string {
    return jobTranslationKey(job, 'description');
  }

  /** 提供天賦模擬器用的技能標題與說明 key。 */
  protected skillTooltip(id: string): SkillTooltipData {
    return {
      id,
      nameKey: this.skillNameKey(id),
      descriptionKey: skillTooltipDescription(id) ? `skill.${localeKeySegment(id)}.tooltipDescription` : undefined,
    };
  }

  /** 取得技能的顯示名稱 key。 */
  protected skillNameKey(id: string): string {
    return `skill.${localeKeySegment(id)}.name`;
  }

  jobDisplayName(job: JobDef): string {
    const male = this.i18n.t(jobTranslationKey(job));
    if (job.femaleNameKey) {
      return `${male} / ${this.i18n.t(jobTranslationKey(job, 'femaleName'))}`;
    }
    return male;
  }

  jobIconUrl(job: JobDef): string | null {
    const manifest = this.manifestService.manifest();
    if (!manifest) return null;
    if (isSecondJob(job.id)) {
      return resolveManifestIconUrl(manifest, `job_${job.id}`);
    }
    const startId = getStartSkill(job.id);
    const startSk = startId ? getSkill(startId) : undefined;
    return startSk ? resolveManifestIconUrl(manifest, startSk.icon) : null;
  }

  skillIconUrl(skill: SkillDef): string | null {
    const manifest = this.manifestService.manifest();
    return manifest ? resolveManifestIconUrl(manifest, skill.icon) : null;
  }

}
