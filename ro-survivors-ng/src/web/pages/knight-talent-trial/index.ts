import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { CHARACTER_STORAGE_KEY, createCharacter, DEFAULT_CHARACTER_LOOK } from '@game/characters';
import { createStarterGear } from '@game/equipment';
import { ACCOUNT_STASH_STORAGE_KEY } from '@game/inventory';
import { DEFAULT_DIFFICULTY, DIFFICULTY_STORAGE_KEY } from '@game/stages';
import { TranslatePipe } from '@web/adapters/locale';
import { SETTINGS_KEY } from '@web/adapters/player-settings';
import { LOCAL_STORAGE_PORT, type StoragePort } from '@web/adapters/storage';
import { RoButtonDirective, RoItemIconDirective } from '@web/ui/controls';

export const KNIGHT_TRIAL_PATH = 'dev/knight-talents';
const characterId = 'knight-talent-trial';
const trials = [
  { id: 'trident', icon: 'trident-pierce', nameKey: 'talent.tridentPierce.name', weapon: 1407 },
  { id: 'ironwall', icon: 'ironwall-bash', nameKey: 'talent.ironwallBash.name', weapon: 1117 },
] as const;

/** 進場前裝備與所選招式相容的武器，角色資料只存於開發路由的記憶體。 */
function prepareTrial(storage: StoragePort, weaponId: number): void {
  for (const key of storage.keys()) storage.remove(key);
  const trident = weaponId === trials[0].weapon;
  const stats = { str: trident ? 28 : 8, agi: 6, vit: trident ? 58 : 42, int: 1, dex: 12, luk: 1 };
  const novice = createCharacter({
    job: 'swordsman', name: '試玩騎士', slot: 0, look: DEFAULT_CHARACTER_LOOK,
    stats: { str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 },
  }, { id: characterId, createdAt: 0, characters: [] });
  const weapon = { ...createStarterGear('trial-weapon', weaponId, novice.id), refine: 5 };
  const armor = { ...createStarterGear('trial-plate', 2357, novice.id), refine: 8 };
  const garment = { ...createStarterGear('trial-mantle', 2504, novice.id), refine: 7 };
  const shoes = { ...createStarterGear('trial-boots', 2406, novice.id), refine: 7 };
  storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([{
    ...novice, promotion: 'knight', level: 90, jobLevel: 30, starterGiven: true, stats,
    equipped: { weapon: weapon.uid, armor: armor.uid, garment: garment.uid, shoes: shoes.uid },
  }]));
  storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ inventory: [weapon, armor, garment, shoes] }));
  storage.write(DIFFICULTY_STORAGE_KEY, JSON.stringify({
    ...DEFAULT_DIFFICULTY, count: 2.6, damage: 1.2, hp: 2.5, speed: 1.25, events: 1.4,
  }));
  storage.write(SETTINGS_KEY, JSON.stringify({ music: 0, ambient: 0, sfx: 0.42 }));
}

/** 選定一張試玩卡後才建立新角色，並交由正式戰鬥頁啟動。 */
@Component({
  selector: 'app-knight-talent-trial',
  imports: [RoButtonDirective, RoItemIconDirective, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main>
      <h1>{{ 'talent.knightTrial.title' | translate }}</h1>
      <div class="choices">
        @for (trial of trials; track trial.id) {
          <button roButton type="button" [attr.aria-pressed]="selected() === trial" (click)="selected.set(trial)">
            <img [roItemIcon]="'talent-icons/' + trial.icon + '.svg'" width="42" height="42" alt="">
            {{ trial.nameKey | translate }}
          </button>
        }
      </div>
      <button roButton type="button" [disabled]="!selected()" (click)="start()">
        {{ 'talent.knightTrial.start' | translate }}
      </button>
    </main>
  `,
  styles: `
    :host { display: grid; min-height: 100dvh; place-items: center; }
    main { display: grid; justify-items: center; gap: 1.25rem; text-align: center; padding: 1rem; }
    h1 { margin: 0; color: #e3edf9; }
    .choices { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.75rem; }
    .choices button { display: grid; min-width: 7.4rem; justify-items: center; gap: 0.5rem; }
    .choices button[aria-pressed="true"] { outline: 2px solid currentColor; outline-offset: 2px; }
  `,
})
export class KnightTalentTrialPage {
  protected readonly trials = trials;
  protected readonly selected = signal<(typeof trials)[number] | undefined>(undefined);
  private readonly router = inject(Router);
  private readonly storage = inject(LOCAL_STORAGE_PORT);

  /** 只接受頁面清單內的卡片。 */
  protected start(): void {
    const trial = this.selected();
    if (!trial) return;
    prepareTrial(this.storage, trial.weapon);
    void this.router.navigate(['/' + KNIGHT_TRIAL_PATH, 'battle'], {
      queryParams: { characterId, stageId: 'byalan', trial: trial.id },
    });
  }
}
