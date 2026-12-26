import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ASSASSIN_TRIALS, ASSASSIN_TRIAL_CHARACTER_ID, createAssassinTrialProfile, isAssassinTrialId, type AssassinTrialId } from '@game';
import { CHARACTER_STORAGE_KEY } from '@game/characters';
import { ACCOUNT_STASH_STORAGE_KEY } from '@game/inventory';
import { DIFFICULTY_STORAGE_KEY } from '@game/stages';
import { BATTLE_SFX } from '@web/adapters/audio';
import { TranslatePipe } from '@web/adapters/locale';
import { RunProgress } from '@web/adapters/run-progress';
import { SETTINGS_KEY } from '@web/adapters/player-settings';
import { LOCAL_STORAGE_PORT, type StoragePort } from '@web/adapters/storage';
import { RoButtonDirective } from '@web/ui/controls';

export const ASSASSIN_TRIAL_PATH = 'dev/assassin-talents';
const LAST_TRIAL = 'ro-survivors.assassin-trial.v1';

/** 使用試玩應用的記憶體儲存建立新角色。呼叫者須提供此試玩應用的隔離儲存。 */
export function resetAssassinTrial(storage: StoragePort): void {
  for (const key of storage.keys()) storage.remove(key);
  const { character, stash, difficulty } = createAssassinTrialProfile();
  storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([character]));
  storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify(stash));
  storage.write(DIFFICULTY_STORAGE_KEY, JSON.stringify(difficulty));
  storage.write(SETTINGS_KEY, JSON.stringify({ music: 0, ambient: 0, sfx: 0.42, autoOpenChests: true, compactDrops: true, comboSummaryOnly: true }));
}

/** 選定個別天賦後進入正式戰鬥及首級三選一。 */
@Component({
  selector: 'app-assassin-talents-trial',
  imports: [RoButtonDirective, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main>
      <h1>{{ 'talent.assassinTrial' | translate }}</h1>
      <div role="group" [attr.aria-label]="'talent.assassinTrial' | translate">
        @for (id of ids; track id) {
          <button type="button" class="talent" [attr.aria-pressed]="selection() === id" (click)="selection.set(id)">
            <img [src]="'talent-icons/' + id + '.png'" width="38" height="38" alt="">
            <span>
              <strong>{{ 'talent.' + talents[id].key + '.name' | translate }}</strong>
              <small>{{ 'talent.' + talents[id].key + '.description' | translate }}</small>
            </span>
          </button>
        }
      </div>
      <button roButton type="button" [disabled]="!selection()" (click)="start()">{{ 'title.play' | translate }}</button>
      @if (resumable) {
        <button roButton type="button" (click)="resume()">{{ 'battle.pause.resume' | translate }}</button>
      }
    </main>
  `,
  styles: `
    :host { display: grid; min-height: 100dvh; place-items: center; }
    main { box-sizing: border-box; display: grid; justify-items: start; gap: 1rem; width: min(100%, 34rem); padding: 1.25rem; }
    h1 { margin: 0; }
    [role="group"] { display: grid; gap: .5rem; width: 100%; }
    .talent { display: flex; align-items: center; gap: 1rem; padding: .8rem; text-align: start; color: inherit;
      background: #242021; border: 1px solid #605351; border-radius: .35rem; cursor: pointer; }
    .talent[aria-pressed="true"] { border-color: #e7b97e; background: #3c2927; }
    .talent img { flex: 0 0 auto; image-rendering: pixelated; }
    .talent span { display: grid; gap: .25rem; }
    .talent small { color: #ebd9c8; }
  `,
})
export class AssassinTalentsTrialPage {
  protected readonly talents = ASSASSIN_TRIALS;
  protected readonly ids = Object.keys(ASSASSIN_TRIALS) as AssassinTrialId[];
  protected readonly selection = signal<AssassinTrialId | null>(null);
  private readonly router = inject(Router);
  private readonly battleSfx = inject(BATTLE_SFX);
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  protected readonly resumable = inject(RunProgress).inspect(ASSASSIN_TRIAL_CHARACTER_ID).state === 'ok';

  /** 清除前一場試玩後，以所選的天賦啟動新局。 */
  protected start(): void {
    const talent = this.selection();
    if (!talent) return;
    resetAssassinTrial(this.storage);
    this.storage.write(LAST_TRIAL, talent);
    this.enter(talent, false);
  }

  /** 使用同一分頁的試玩存檔，回到先前選定的天賦。 */
  protected resume(): void {
    const talent = this.storage.read(LAST_TRIAL);
    if (isAssassinTrialId(talent)) this.enter(talent, true);
  }

  /** 用正式入場路由啟動新局或讀取記憶體中的續玩資料。 */
  private enter(talent: AssassinTrialId, resume: boolean): void {
    this.battleSfx.unlock();
    void this.router.navigate(['/' + ASSASSIN_TRIAL_PATH, 'battle'], {
      queryParams: { characterId: ASSASSIN_TRIAL_CHARACTER_ID, stageId: 'byalan', talent, ...(resume && { resume: '1' }) },
    });
  }
}
