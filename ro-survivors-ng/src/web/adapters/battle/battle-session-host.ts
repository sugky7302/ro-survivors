import { Injectable, NgZone, effect, inject, signal, type OnDestroy } from '@angular/core';
import { PlayerPreferencesRepository } from '@web/adapters/player-settings';
import { MenuAudio } from '@web/adapters/settings';
import { BATTLE_SFX } from '@web/adapters/audio';
import { TranslateService } from '@web/adapters/locale';
import { BattleArenaSession, type BattleArenaCanvasElements, type BattleArenaHooks, type BattleArenaMountOptions } from './battle-arena-session';

/** 管理一個頁面的場次。離頁時釋放場次資源，戰鬥播放器由應用程式共用。 */
@Injectable()
export class BattleSessionHost implements OnDestroy {
  private readonly zone = inject(NgZone);
  private readonly audio = inject(MenuAudio);
  private readonly preferences = inject(PlayerPreferencesRepository);
  private readonly translate = inject(TranslateService);
  private readonly battleSfx = inject(BATTLE_SFX);
  private readonly current = signal<BattleArenaSession | null>(null);
  readonly session = this.current.asReadonly();

  /** 訂閱偏好。場次切換時將目前顯示設定同步給場景。 */
  constructor() {
    effect(() => this.session()?.applyPreferences());
  }

  /** 準備新的戰鬥或訓練局。呼叫端先持有場次，再以 mount 載入資源。 */
  createSession(
    elements: BattleArenaCanvasElements, options: BattleArenaMountOptions, hooks: BattleArenaHooks,
  ): BattleArenaSession {
    this.unmount();
    const { config } = options;
    this.battleSfx.setTrialImpactMix(Boolean(config.officialTalents && ['knight', 'assassin', 'wizard'].includes(config.character.promotion ?? config.character.job) ||
      config.assassinTrial || config.knightTalentTrial || config.gunpowderBashTrial || config.wizardTalentsTrial));
    const run = new BattleArenaSession(elements, options, hooks, this.zone, this.battleSfx, this.audio,
      () => this.preferences.preferences(), this.translate);
    this.current.set(run);
    return run;
  }

  /** 結束目前場次，以便重新掛載或離開戰鬥。 */
  unmount(options?: { readonly releaseContext?: boolean }): void {
    this.session()?.dispose(options);
    this.current.set(null);
  }

  /** 釋放目前的場次資源，包括本局聲部。 */
  ngOnDestroy(): void {
    this.unmount({ releaseContext: true });
  }
}
