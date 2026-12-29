import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { encodeRunSnapshot, runSnapshotKey } from '@game';
import { CHARACTER_STORAGE_KEY } from '@game/characters';
import { ACCOUNT_STASH_STORAGE_KEY } from '@game/inventory';
import { DIFFICULTY_STORAGE_KEY } from '@game/stages';
import { officialTalentIconSource } from '@web/adapters/assets';
import { TranslatePipe } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { RoButtonDirective, RoItemIconDirective } from '@web/ui/controls';
import {
  createOfficialTrialScenario, OFFICIAL_TRIAL_JOBS, OFFICIAL_TRIAL_PATH, OFFICIAL_TRIAL_STAGE,
  type OfficialTrialJob,
} from './trial-scenario';

export { OFFICIAL_TRIAL_PATH, spawnOfficialTrialMonsters } from './trial-scenario';

const JOBS = Object.keys(OFFICIAL_TRIAL_JOBS) as OfficialTrialJob[];
const LAST_JOB_KEY = 'official-trial.last-job';
const LAST_SELECTION_KEY = 'official-trial.last-selection';

/** 讓試玩者選擇合成角色與天賦，再走正式的續玩及升級選卡。 */
@Component({
  selector: 'app-official-talents-trial',
  imports: [RoButtonDirective, RoItemIconDirective, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="ro-window">
      <h1 class="ro-title">{{ 'talent.officialTrial.title' | translate }}</h1>
      <div class="trial-body">
        <fieldset class="jobs">
          <legend>{{ 'talent.panel.selectJob' | translate }}</legend>
          @for (id of jobs; track id) {
            <label>
              <input name="trial-job" type="radio" [checked]="job() === id" (change)="selectJob(id)">
              <span>{{ 'job.' + id + '.name' | translate }}</span>
            </label>
          }
        </fieldset>
        <fieldset>
          <legend>{{ 'talent.wizardTrial.choose' | translate }}</legend>
          @for (card of cards[job()].cards; track card.id) {
            <label class="talent-option">
              <input name="trial-talent" type="radio" [checked]="selection() === card.id" (change)="selection.set(card.id)">
              <img [roItemIcon]="talentIcon(card.id)" width="32" height="32" alt="">
              <span>
                <strong>{{ card.nameKey | translate }}</strong>
                <small>{{ card.descriptionKey | translate }}</small>
              </span>
            </label>
          }
          <label>
            <input name="trial-talent" type="radio" [checked]="selection() === 'all'" (change)="selection.set('all')">
            <span>
              <strong>{{ 'talent.officialTrial.all' | translate }}</strong>
              <small>{{ 'talent.officialTrial.allHint' | translate }}</small>
            </span>
          </label>
        </fieldset>
        @if (failed()) {
          <p role="alert">{{ 'talent.officialTrial.error' | translate }}</p>
        }
        <button roButton variant="primary" type="button" (click)="start()">{{ 'title.play' | translate }}</button>
      </div>
    </main>
  `,
  styles: `
    :host {
      display: flex; flex-direction: column; height: 100dvh; overflow: auto;
      padding: 1rem; color-scheme: light; color: var(--ro-text); background: var(--ro-menu-backdrop);
    }
    main { flex: none; width: min(100%, 34rem); max-width: none; margin: auto; }
    h1 { font-size: var(--fs-xl); }
    .trial-body { padding: clamp(.8rem, 3vw, 1.4rem); font-size: var(--fs-lg); line-height: 1.4; }
    fieldset { display: grid; gap: .5rem; border: 0; padding: 0; margin: 0 0 1rem; min-inline-size: 0; }
    .jobs { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    legend { padding: 0 0 .5rem; font-weight: 800; }
    label {
      display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: .5rem;
      min-height: 44px; padding: .55rem; border: 1px solid var(--ro-border);
      border-radius: var(--radius-btn); background: var(--ro-surface); cursor: pointer;
    }
    .talent-option { grid-template-columns: auto auto minmax(0, 1fr); }
    label:has(input:checked) {
      border-color: var(--ro-blue-2); background: var(--ro-selected); box-shadow: inset 3px 0 var(--ro-blue-2);
    }
    label:has(input:focus-visible) { outline: 2px solid var(--ro-blue-3); outline-offset: 2px; }
    input { margin: 0; accent-color: var(--ro-blue-2); }
    small { display: block; margin-top: .15rem; font-size: var(--fs-md); }
    button { width: 100%; min-height: 44px; margin: 0; }
  `,
})
export class OfficialTalentsTrialPage {
  private readonly router = inject(Router);
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  protected readonly jobs = JOBS;
  protected readonly cards = OFFICIAL_TRIAL_JOBS;
  protected readonly talentIcon = officialTalentIconSource;
  protected readonly job = signal(JOBS.find(id => id === this.storage.read(LAST_JOB_KEY)) ?? 'knight');
  protected readonly selection = signal(this.storage.read(LAST_SELECTION_KEY) ?? this.cards[this.job()].cards[0].id);
  protected readonly failed = signal(false);

  /** 切換職業後重設為該職業可用的第一招。 */
  protected selectJob(job: OfficialTrialJob): void {
    this.job.set(job);
    this.selection.set(this.cards[job].cards[0].id);
  }

  /** 建立試玩快照後才清理舊試玩進度。正式資料從未交由此應用儲存。 */
  protected start(): void {
    this.failed.set(false);
    const job = this.job();
    const selection = this.selection();
    try {
      const { character, stash, difficulty, snapshot } = createOfficialTrialScenario(job, selection);
      const encoded = encodeRunSnapshot(snapshot);
      for (const key of this.storage.keys()) this.storage.remove(key);
      this.storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([character]));
      this.storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify(stash));
      this.storage.write(DIFFICULTY_STORAGE_KEY, JSON.stringify(difficulty));
      this.storage.write(runSnapshotKey(character.id), encoded);
      this.storage.write(LAST_JOB_KEY, job);
      this.storage.write(LAST_SELECTION_KEY, selection);
      void this.router.navigate(['/' + OFFICIAL_TRIAL_PATH, 'battle'], {
        queryParams: { characterId: character.id, stageId: OFFICIAL_TRIAL_STAGE, resume: '1' },
      });
    } catch (error) {
      console.error(error);
      this.failed.set(true);
    }
  }
}

/** 為正式戰鬥提供返回試玩選單的觸控捷徑。 */
@Component({
  selector: 'app-official-talents-trial-battle',
  imports: [RouterOutlet, RouterLink, RoButtonDirective, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <router-outlet />
    <a roButton [routerLink]="menu">{{ 'talent.officialTrial.switch' | translate }}</a>
  `,
  styles: `
    :host { display: block; width: 100%; height: 100%; }
    a { position: fixed; z-index: 49; inset-inline-end: .5rem; top: max(8rem, 15dvh);
      min-height: 44px; display: inline-flex; align-items: center; }
  `,
})
export class OfficialTalentsTrialBattle {
  protected readonly menu = '/' + OFFICIAL_TRIAL_PATH;
}
