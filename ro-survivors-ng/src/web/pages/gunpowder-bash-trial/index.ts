import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { CHARACTER_STORAGE_KEY, createCharacter, DEFAULT_CHARACTER_LOOK } from '@game/characters';
import { createStarterGear } from '@game/equipment';
import { ACCOUNT_STASH_STORAGE_KEY } from '@game/inventory';
import { DEFAULT_DIFFICULTY, DIFFICULTY_STORAGE_KEY } from '@game/stages';
import { TranslatePipe } from '@web/adapters/locale';
import { SETTINGS_KEY } from '@web/adapters/player-settings';
import { LOCAL_STORAGE_PORT, type StoragePort } from '@web/adapters/storage';
import { RoButtonDirective } from '@web/ui/controls';

export const START_PATH = 'dev/gunpowder-bash';
const TRIAL_KNIGHT_ID = 'gunpowder-trial-knight';
const TRIAL_STAGE_ID = 'byalan';

/** 只提供合成角色與試玩設定。重新開局會清除本次試玩的記憶體資料。 */
export function resetTrial(storage: StoragePort): void {
  for (const key of storage.keys()) storage.remove(key);
  const novice = createCharacter({
    job: 'swordsman', name: '火藥騎士', slot: 0, look: DEFAULT_CHARACTER_LOOK,
    stats: { str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 },
  }, { id: TRIAL_KNIGHT_ID, createdAt: 0, characters: [] });
  const sword = { ...createStarterGear('trial-claymore', 1117, novice.id), refine: 5 };
  const armor = { ...createStarterGear('trial-plate', 2357, novice.id), refine: 8 };
  const garment = { ...createStarterGear('trial-mantle', 2504, novice.id), refine: 7 };
  const shoes = { ...createStarterGear('trial-boots', 2406, novice.id), refine: 7 };
  const character = {
    ...novice, promotion: 'knight', level: 90, jobLevel: 30, starterGiven: true,
    stats: { str: 8, agi: 6, vit: 42, int: 1, dex: 12, luk: 1 },
    equipped: { weapon: sword.uid, armor: armor.uid, garment: garment.uid, shoes: shoes.uid },
  };
  storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([character]));
  storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ inventory: [sword, armor, garment, shoes] }));
  // 使用正式狩獵的自訂難度。波次、怪物及碰撞沿用關卡資料。
  storage.write(DIFFICULTY_STORAGE_KEY, JSON.stringify({
    ...DEFAULT_DIFFICULTY, count: 2.6, damage: 1.2, hp: 2.5, speed: 1.25, events: 1.4,
  }));
  // 為重擊、爆燃與原有戰鬥音效同時播放保留輸出餘裕。
  storage.write(SETTINGS_KEY, JSON.stringify({ music: 0, ambient: 0, sfx: 0.42 }));
}

/** 進場前只顯示天賦名稱和開始按鈕。開局沿用正式戰鬥元件。 */
@Component({
  selector: 'app-gunpowder-bash-trial',
  imports: [RoButtonDirective, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="ro-window">
      <h1 class="ro-title">{{ 'talent.gunpowderBash.name' | translate }}</h1>
      <div class="trial-body">
        <button roButton variant="primary" type="button" (click)="start()">{{ 'title.play' | translate }}</button>
      </div>
    </main>
  `,
  styles: `
    :host {
      display: flex; flex-direction: column; height: 100dvh; overflow: auto;
      padding: 1rem; color-scheme: light; color: var(--ro-text); background: var(--ro-menu-backdrop);
    }
    main { flex: none; width: min(100%, 24rem); max-width: none; margin: auto; }
    h1 { font-size: var(--fs-xl); }
    .trial-body { padding: 1.25rem; font-size: var(--fs-lg); }
    button { width: 100%; min-height: 44px; margin: 0; }
  `,
})
export class GunpowderBashTrialPage {
  private readonly router = inject(Router);
  private readonly storage = inject(LOCAL_STORAGE_PORT);

  /** 以新角色資料開局。試玩的結算只會留在本次記憶體。 */
  protected start(): void {
    resetTrial(this.storage);
    void this.router.navigate(['/' + START_PATH, 'battle'], {
      queryParams: { characterId: TRIAL_KNIGHT_ID, stageId: TRIAL_STAGE_ID },
    });
  }
}
