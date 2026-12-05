/**
 * 獨立全職業天賦樹模擬器頁面（對應路由 'talents' 與原作 talents.html）。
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
import { ActivatedRoute, RouterLink } from '@angular/router';
import { combineLatest } from 'rxjs';
import {
  getFirstJobs,
  getJob,
  getSecondJobs,
  getStartSkill,
  isSecondJob,
  type JobDef,
  type JobId,
} from '@entities/job';
import { getSkill, type SkillDef } from '@entities/skill';
import {
  TALENT_JOB_META,
  TALENT_POINTS_PER_ROW,
  getJobTalents,
} from '@entities/talent';
import { TalentTreeBoardComponent } from '@features/talent-tree';
import { AssetManifestService, resolveManifestIconUrl } from '@shared/lib/assets';
import {
  TranslatePipe,
  TranslateService,
  localeOptions,
  type Locale,
} from '@shared/lib/i18n';
import {
  CALCULATOR_MAX_JOB_LEVEL,
  createTalentCalculatorStore,
} from '../model/talent-calculator.store';

interface JobLineVm {
  readonly first: JobDef;
  readonly seconds: readonly JobDef[];
}

@Component({
  selector: 'ro-talent-calculator-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TalentTreeBoardComponent, TranslatePipe],
  template: `
    <div class="calc-shell">
      <main class="calc-main">
        <header class="calc-header">
          <h1>{{ 'Árboles de talentos' | translate }}</h1>
          <div class="lang-switch" role="group" [attr.aria-label]="'Idioma' | translate">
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
          <a class="home-link" routerLink="/">{{ 'Jugar' | translate }}</a>
        </header>

        <article class="calc-article">
          <p class="lead">
            {{
              'Los talentos de todas las clases, tal como están ahora en el juego. Pasa el ratón (o toca) por un talento o una skill para ver lo que hace.'
                | translate
            }}
          </p>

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
                    <span class="none">{{ 'Sin 2nd job por ahora' | translate }}</span>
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
                  {{ (isSecond() ? '2nd job' : '1st job') | translate }}
                </span>
                @if (isSecond()) {
                  <span class="tag dev">{{ 'En desarrollo' | translate }}</span>
                }
              </div>

              <p class="jobdesc">{{ job.desc | translate }}</p>

              <div class="rule">
                @if (isSecond()) {
                  <span
                    [innerHTML]="'Viene de {base}, cuyo árbol conserva (50 puntos). Al subir eliges <b>una sola</b> de estas tres ramas como especialización y pones en ella sus 50 puntos: suma sus 2 skills. Cada clase de 2nd job está aún en desarrollo y puede cambiar.' | translate: { base: baseJobName() }"
                  ></span>
                } @else {
                  {{
                    '50 puntos de talento (uno por cada Job Lv), repartidos como quieras entre sus tres ramas.'
                      | translate
                  }}
                }
              </div>

              @if (jobSkills().length > 0) {
                <div class="skills-row">
                  <span>
                    {{ (isSecond() ? 'Skills que enseñan sus ramas' : 'Skills') | translate }}
                  </span>
                  @for (skill of jobSkills(); track skill.id) {
                    <button
                      type="button"
                      class="skill-btn"
                      [class.active]="hoveredSkill()?.id === skill.id"
                      [attr.title]="skill.name | translate"
                      (mouseenter)="hoveredSkill.set(skill)"
                      (mouseleave)="hoveredSkill.set(null)"
                      (click)="hoveredSkill.set(hoveredSkill()?.id === skill.id ? null : skill)"
                    >
                      @if (skillIconUrl(skill); as sIco) {
                        <img [src]="sIco" alt="" />
                      } @else {
                        <span>{{ (skill.name | translate).slice(0, 2) }}</span>
                      }
                    </button>
                  }
                </div>

                @if (hoveredSkill(); as sk) {
                  <div class="skill-preview">
                    <b>{{ sk.name | translate }}</b>
                    <span>{{ (sk.desc ?? '') | translate }}</span>
                  </div>
                }
              }

              <div class="calc-bar">
                <b>
                  {{
                    'Puntos: {n}/{max}'
                      | translate: { n: store.spentPoints(), max: maxJobLevel }
                  }}
                </b>
                <span class="mode-group">
                  <button
                    type="button"
                    [class.active]="store.mode() === 'add'"
                    (click)="store.setMode('add')"
                  >
                    {{ 'Poner puntos' | translate }}
                  </button>
                  <button
                    type="button"
                    [class.active]="store.mode() === 'remove'"
                    (click)="store.setMode('remove')"
                  >
                    {{ 'Quitar puntos' | translate }}
                  </button>
                </span>
                <button
                  type="button"
                  class="reset-btn"
                  [disabled]="store.spentPoints() === 0"
                  (click)="store.resetCurrentJob()"
                >
                  {{ 'Reiniciar talentos' | translate }}
                </button>
                <span class="muted">
                  {{
                    'Clic en un talento para poner un punto; clic derecho (o el modo Quitar puntos) para quitarlo.'
                      | translate
                  }}
                </span>
              </div>

              <ro-talent-tree-board
                [treeJobId]="store.selectedJobId()"
                [currentJobId]="store.selectedJobId()"
                [jobLevel]="maxJobLevel"
                [allocations]="store.currentAllocations()"
                [lockedSpec]="store.lockedSpec()"
                [mode]="store.mode()"
                instanceId="calc-tt"
                (nodeAllocate)="store.allocate($event)"
                (nodeDeallocate)="store.deallocate($event)"
              />

              <div class="legend">
                <span><i class="l"></i>{{ 'Aprende una skill' | translate }}</span>
                <span><i class="f"></i>{{ 'Talento final' | translate }}</span>
                <span>⚔ {{ 'Solo con ciertas armas' | translate }}</span>
                <span>{{ 'El número: rangos del talento' | translate }}</span>
              </div>
            </section>
          }

          <footer class="calc-foot">
            {{
              'Cada clase tiene 3 ramas; las filas se abren cada {n} puntos puestos en la rama.'
                | translate: { n: pointsPerRow }
            }}
            <a routerLink="/">{{ 'Volver al juego' | translate }}</a>
          </footer>
        </article>
      </main>
    </div>
  `,
  styles: `
    .calc-shell {
      min-height: 100vh;
      padding: 20px 14px 44px;
      background:
        radial-gradient(ellipse 80% 50% at 50% 0%, rgba(255, 255, 255, 0.6), transparent 70%),
        linear-gradient(180deg, #b9cdf2 0%, #8fa8de 55%, #6b86c6 100%);
    }

    .calc-main {
      max-width: 1180px;
      margin: 0 auto;
      background: linear-gradient(180deg, #fdfdff, var(--ro-panel) 60%, #eef2fa);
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
      background: rgba(255, 255, 255, 0.92);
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
      background: var(--ro-blue-2);
      color: #fff;
    }

    .home-link {
      color: #fff;
      font-weight: 900;
      text-decoration: none;
      font-size: 14px;
      padding: 4px 12px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.22);
    }

    .home-link:hover {
      background: rgba(255, 255, 255, 0.34);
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
      background: #fff;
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

    .job:hover {
      background: var(--ro-panel-2);
    }

    .job.active {
      background: var(--ro-blue-2);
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
      background: #fff4dd;
      border-color: #e8c98a;
      color: #8a5a00;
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
      background: #fff;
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

    .skill-preview {
      margin-bottom: 10px;
      padding: 6px 10px;
      border-radius: 8px;
      background: #fff;
      border: 1px solid var(--ro-line);
      font-size: var(--fs-xs);
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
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
      background: #fff;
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
      background: var(--ro-blue-2);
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

    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 14px;
      margin: 12px 0 0;
      font-size: 13px;
      color: var(--ro-muted);
    }

    .legend i {
      display: inline-block;
      width: 12px;
      height: 12px;
      border-radius: 3px;
      border: 2px solid var(--ro-line);
      vertical-align: -1px;
      margin-right: 4px;
    }

    .legend i.l {
      border-color: var(--ro-green);
      background: #eef8f0;
    }

    .legend i.f {
      border-color: #c79a3a;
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
export class TalentCalculatorPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(TranslateService);
  private readonly manifestService = inject(AssetManifestService);

  readonly store = createTalentCalculatorStore('swordsman');
  readonly maxJobLevel = CALCULATOR_MAX_JOB_LEVEL;
  readonly pointsPerRow = TALENT_POINTS_PER_ROW;
  readonly languages = localeOptions.map((opt) => ({
    id: opt.id,
    label: opt.id === 'zh-TW' ? '中文' : opt.id.toUpperCase(),
  }));

  readonly jobLines: readonly JobLineVm[] = getFirstJobs().map((first) => ({
    first,
    seconds: getSecondJobs(first.id),
  }));

  readonly hoveredSkill = signal<SkillDef | null>(null);
  readonly currentLocale = computed(() => this.i18n.locale());

  readonly selectedJob = computed<JobDef | undefined>(() =>
    getJob(this.store.selectedJobId() as JobId),
  );

  readonly isSecond = computed<boolean>(() => {
    const job = this.selectedJob();
    return !!job && isSecondJob(job.id);
  });

  readonly baseJobName = computed<string>(() => {
    const job = this.selectedJob();
    const base = job?.base ? getJob(job.base) : undefined;
    return base ? this.i18n.translate(base.name) : '';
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

  ngOnInit(): void {
    void this.manifestService.load().catch(() => {});
    combineLatest([this.route.fragment, this.route.queryParamMap])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([fragment, query]) => {
        const job = (fragment || query.get('job') || '').toLowerCase();
        if (!Object.hasOwn(TALENT_JOB_META, job)) return;
        this.store.selectJob(job);
        this.hoveredSkill.set(null);
      });
  }

  selectJob(jobId: string): void {
    if (!Object.hasOwn(TALENT_JOB_META, jobId)) return;
    this.store.selectJob(jobId);
    this.hoveredSkill.set(null);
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

  jobDisplayName(job: JobDef): string {
    const male = this.i18n.translate(job.name);
    if (job.nameF) {
      return `${male} / ${this.i18n.translate(job.nameF)}`;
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
