import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { CHARACTER_STORAGE_KEY } from '@game/characters';
import { buildWizardTrialProfile, WIZARD_TRIAL_CHARACTER_ID } from '@game/skills';
import { ACCOUNT_STASH_STORAGE_KEY } from '@game/inventory';
import { DIFFICULTY_STORAGE_KEY } from '@game/stages';
import { TranslatePipe } from '@web/adapters/locale';
import { RunProgress } from '@web/adapters/run-progress';
import { SETTINGS_KEY } from '@web/adapters/player-settings';
import { LOCAL_STORAGE_PORT, type StoragePort } from '@web/adapters/storage';
import { RoButtonDirective, RoItemIconDirective } from '@web/ui/controls';

export const WIZARD_TRIAL_PATH = 'dev/wizard-talents';
const TRIAL_STAGE = 'byalan';
const TRIAL_TALENT_KEY = 'wizard-talents-trial.selected';

const CARDS = [
  { id: 'icePrison', icon: 'talent-icons/ice-prison.png' },
  { id: 'thunderIceNeedle', icon: 'talent-icons/thunder-ice-needle.png' },
  { id: 'doublePageChant', icon: 'talent-icons/double-page-chant.png' },
] as const;

/** 以固定的合成角色測三張天賦。資料由試玩專用的記憶體儲存提供。 */
function resetWizardTrial(storage: StoragePort): void {
  for (const key of storage.keys()) storage.remove(key);
  const { character, inventory, difficulty } = buildWizardTrialProfile();
  storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([character]));
  storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ inventory }));
  storage.write(DIFFICULTY_STORAGE_KEY, JSON.stringify(difficulty));
  storage.write(SETTINGS_KEY, JSON.stringify({ music: 0, ambient: 0, sfx: 0.42 }));
}

/** 先指定想試的卡，再由正式戰鬥頁建立關卡及升級手牌。 */
@Component({
  selector: 'app-wizard-talents-trial',
  imports: [RoButtonDirective, RoItemIconDirective, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="ro-window">
      <h1 class="ro-title">{{ 'talent.wizardTrial.name' | translate }}</h1>
      <div class="trial-body">
        <fieldset>
          <legend>{{ 'talent.wizardTrial.choose' | translate }}</legend>
          @for (card of cards; track card.id) {
            <label>
              <input type="radio" name="talent" [value]="card.id" [checked]="selected() === card.id"
                (change)="selected.set(card.id)">
              <img [roItemIcon]="card.icon" alt="" width="36" height="36">
              <span>
                <strong>{{ 'talent.' + card.id + '.name' | translate }}</strong>
                <small>{{ 'talent.' + card.id + '.description' | translate }}</small>
              </span>
            </label>
          }
        </fieldset>
        <p>{{ 'talent.wizardTrial.hint' | translate }}</p>
        <button roButton variant="primary" type="button" (click)="start()">{{ 'title.play' | translate }}</button>
        @if (resumeTalent) {
          <button roButton type="button" (click)="resume()">{{ 'battle.pause.resume' | translate }}</button>
        }
      </div>
    </main>
  `,
  styles: `
    :host {
      display: flex; flex-direction: column; height: 100dvh; overflow: auto;
      padding: 1rem; color-scheme: light; color: var(--ro-text); background: var(--ro-menu-backdrop);
    }
    main { flex: none; width: min(100%, 32rem); max-width: none; margin: auto; }
    h1 { font-size: var(--fs-xl); }
    .trial-body { padding: 1.25rem; font-size: var(--fs-lg); line-height: 1.5; }
    fieldset { display: grid; gap: .5rem; border: 0; padding: 0; margin: 0 0 1rem; min-inline-size: 0; }
    legend { padding: 0 0 .5rem; font-weight: 800; }
    label {
      display: grid; grid-template-columns: auto auto minmax(0, 1fr); align-items: center; gap: .65rem;
      min-height: 44px; padding: .75rem; border: 1px solid var(--ro-border);
      border-radius: var(--radius-btn); background: var(--ro-surface); cursor: pointer;
    }
    label:has(input:checked) {
      border-color: var(--ro-blue-2); background: var(--ro-selected);
      box-shadow: inset 3px 0 var(--ro-blue-2);
    }
    label:has(input:focus-visible) { outline: 2px solid var(--ro-blue-3); outline-offset: 2px; }
    input { margin: 0; accent-color: var(--ro-blue-2); }
    small { display: block; margin-top: .15rem; font-size: var(--fs-md); }
    p { margin: 0 0 1rem; }
    button { width: 100%; min-height: 44px; margin: 0; }
    button + button { margin-top: .5rem; }
  `,
})
export class WizardTalentsTrialPage {
  protected readonly cards = CARDS;
  protected readonly selected = signal<(typeof CARDS)[number]['id']>('icePrison');
  private readonly router = inject(Router);
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  protected readonly resumeTalent = inject(RunProgress).read(WIZARD_TRIAL_CHARACTER_ID)
    ? CARDS.find(card => card.id === this.storage.read(TRIAL_TALENT_KEY))?.id : undefined;

  /** 以新的合成角色開始所選試玩。重新開始會清空之前的局內存檔。 */
  protected start(): void {
    resetWizardTrial(this.storage);
    const talent = this.selected();
    this.storage.write(TRIAL_TALENT_KEY, talent);
    this.openBattle(talent, false);
  }

  /** 由正式續玩流程還原先前的試玩，包含已選卡與待命中的天賦。 */
  protected resume(): void {
    if (this.resumeTalent) this.openBattle(this.resumeTalent, true);
  }

  /** 試玩用網址保留相同的候選卡，續玩時由正式戰鬥讀取對應的記憶體快照。 */
  private openBattle(talent: (typeof CARDS)[number]['id'], resume: boolean): void {
    void this.router.navigate(['/' + WIZARD_TRIAL_PATH, 'battle'], {
      queryParams: { characterId: WIZARD_TRIAL_CHARACTER_ID, stageId: TRIAL_STAGE, talent, ...(resume && { resume: '1' }) },
    });
  }
}
