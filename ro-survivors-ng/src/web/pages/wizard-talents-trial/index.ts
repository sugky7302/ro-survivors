import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { CHARACTER_STORAGE_KEY, createCharacter, DEFAULT_CHARACTER_LOOK } from '@game/characters';
import { createStarterGear } from '@game/equipment';
import { ACCOUNT_STASH_STORAGE_KEY } from '@game/inventory';
import { DEFAULT_DIFFICULTY, DIFFICULTY_STORAGE_KEY } from '@game/stages';
import { TranslatePipe } from '@web/adapters/locale';
import { RunProgress } from '@web/adapters/run-progress';
import { SETTINGS_KEY } from '@web/adapters/player-settings';
import { LOCAL_STORAGE_PORT, type StoragePort } from '@web/adapters/storage';
import { RoButtonDirective } from '@web/ui/controls';

export const WIZARD_TRIAL_PATH = 'dev/wizard-talents';
const TRIAL_CHARACTER = 'wizard-talents-trial';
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
  const novice = createCharacter({
    job: 'mage', name: '試玩巫師', slot: 0, look: DEFAULT_CHARACTER_LOOK,
    stats: { str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 },
  }, { id: TRIAL_CHARACTER, createdAt: 0, characters: [] });
  const staff = { ...createStarterGear('trial-staff', 1604, novice.id), refine: 5 };
  const armor = { ...createStarterGear('trial-coat', 2308, novice.id), refine: 7 };
  const garment = { ...createStarterGear('trial-mantle', 2504, novice.id), refine: 7 };
  const shoes = { ...createStarterGear('trial-boots', 2406, novice.id), refine: 7 };
  const character = {
    ...novice, promotion: 'wizard', level: 90, jobLevel: 30, starterGiven: true,
    stats: { str: 1, agi: 1, vit: 38, int: 24, dex: 39, luk: 1 },
    equipped: { weapon: staff.uid, armor: armor.uid, garment: garment.uid, shoes: shoes.uid },
  };
  storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([character]));
  storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ inventory: [staff, armor, garment, shoes] }));
  storage.write(DIFFICULTY_STORAGE_KEY, JSON.stringify({
    ...DEFAULT_DIFFICULTY, count: 2.6, damage: 1.2, hp: 2.5, speed: 1.25, events: 1.4, bank: 1,
  }));
  storage.write(SETTINGS_KEY, JSON.stringify({ music: 0, ambient: 0, sfx: 0.42 }));
}

/** 先指定想試的卡，再由正式戰鬥頁建立關卡及升級手牌。 */
@Component({
  selector: 'app-wizard-talents-trial',
  imports: [RoButtonDirective, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main>
      <h1>{{ 'talent.wizardTrial.name' | translate }}</h1>
      <fieldset>
        <legend>{{ 'talent.wizardTrial.choose' | translate }}</legend>
        @for (card of cards; track card.id) {
          <label>
            <input type="radio" name="talent" [value]="card.id" [checked]="selected() === card.id"
              (change)="selected.set(card.id)">
            <img [src]="card.icon" alt="" width="36" height="36">
            <span>
              <strong>{{ 'talent.' + card.id + '.name' | translate }}</strong>
              <small>{{ 'talent.' + card.id + '.description' | translate }}</small>
            </span>
          </label>
        }
      </fieldset>
      <p>{{ 'talent.wizardTrial.hint' | translate }}</p>
      <button roButton type="button" (click)="start()">{{ 'title.play' | translate }}</button>
      @if (resumeTalent) {
        <button roButton type="button" (click)="resume()">{{ 'battle.pause.resume' | translate }}</button>
      }
    </main>
  `,
  styles: `
    :host { display: grid; min-height: 100dvh; place-items: center; }
    main { width: min(100%, 32rem); padding: 1.25rem; }
    h1 { margin: 0 0 1.25rem; }
    fieldset { display: grid; gap: .5rem; border: 0; padding: 0; margin: 0 0 1.25rem; min-inline-size: 0; }
    legend { padding: 0 0 .5rem; }
    label { display: grid; grid-template-columns: auto auto 1fr; align-items: center; gap: .65rem;
      border: 1px solid #4b5867; border-radius: .5rem; padding: .75rem; cursor: pointer; }
    label:has(input:checked) { border-color: #83d9f7; background: #143044; }
    label:focus-within { outline: 2px solid #83d9f7; outline-offset: 2px; }
    small { display: block; margin-top: .2rem; }
    p { margin: 0 0 1rem; }
    button { width: 100%; }
    button + button { margin-top: .5rem; }
  `,
})
export class WizardTalentsTrialPage {
  protected readonly cards = CARDS;
  protected readonly selected = signal<(typeof CARDS)[number]['id']>('icePrison');
  private readonly router = inject(Router);
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  protected readonly resumeTalent = inject(RunProgress).read(TRIAL_CHARACTER)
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
      queryParams: { characterId: TRIAL_CHARACTER, stageId: TRIAL_STAGE, talent, ...(resume && { resume: '1' }) },
    });
  }
}
