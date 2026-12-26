import { Injectable, NgZone, effect, inject, signal, type OnDestroy } from '@angular/core';
import { PlayerPreferencesRepository } from '@web/adapters/player-settings';
import { MenuAudio } from '@web/adapters/settings';
import { GameAudio } from '@web/adapters/audio';
import { TranslateService } from '@web/adapters/locale';
import { BattleArenaSession, type BattleArenaCanvasElements, type BattleArenaHooks, type BattleArenaMountOptions } from './battle-arena-session';

/** 管理一個頁面的場次。換樓時沿用播放器，離頁時釋放所有資源。 */
@Injectable()
export class BattleSessionHost implements OnDestroy {
  private readonly zone = inject(NgZone);
  private readonly audio = inject(MenuAudio);
  private readonly preferences = inject(PlayerPreferencesRepository);
  private readonly translate = inject(TranslateService);
  private readonly battleSfx = new GameAudio();
  private readonly current = signal<BattleArenaSession | null>(null);
  readonly session = this.current.asReadonly();

  /** 訂閱偏好。場次切換時將目前設定同步給場景與音效。 */
  constructor() {
    effect(() => this.session()?.applyPreferences());
  }

  /** 準備新的戰鬥或訓練局。呼叫端先持有場次，再以 mount 載入資源。 */
  createSession(
    elements: BattleArenaCanvasElements, options: BattleArenaMountOptions, hooks: BattleArenaHooks,
  ): BattleArenaSession {
    this.unmount();
    const { config } = options;
    const sample = config.gunpowderBashTrial || config.wizardTalentsTrial === 'icePrison';
    const player = sample ? this.audio.trialBattlePlayer() : this.battleSfx;
    const run = new BattleArenaSession(elements, options, hooks, this.zone, player, this.audio,
      () => this.preferences.preferences(), this.translate);
    this.current.set(run);
    return run;
  }

  /** 結束目前場次，以便重新掛載或離開戰鬥。 */
  unmount(options?: { readonly releaseContext?: boolean }): void {
    this.session()?.dispose(options);
    this.current.set(null);
  }

  /** 還原未完成的場次資源，並關閉跨樓層的音效播放器。 */
  ngOnDestroy(): void {
    this.unmount({ releaseContext: true });
    this.battleSfx.dispose();
  }
}
