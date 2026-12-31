import { DestroyRef, DOCUMENT, effect, inject, Injectable } from '@angular/core';
import { PlayerPreferencesRepository } from '@web/adapters/player-settings';
import { BATTLE_SFX, GameAudio, type BgmId } from '@web/adapters/audio';
import { shouldPlayClickTick } from './click-tick-rules';

const UI_SOUND = 'assets/sounds/ef_coin.wav';

/** 集中管理選單音樂和按鈕音效，並套用玩家的音量設定。 */
@Injectable({ providedIn: 'root' })
export class MenuAudio {
  private readonly audio = new GameAudio();
  private track: BgmId | null = null;
  private unlocked = false;
  private lastUiSound = 0;

  /** 應用程式啟動時初始化各聲道，並在點擊傳入元件前判斷介面音效。 */
  constructor() {
    const document = inject(DOCUMENT);
    const repository = inject(PlayerPreferencesRepository);
    const view = document.defaultView;
    const controller = new AbortController();
    const options = { signal: controller.signal };
    // 戰鬥頁是延遲載入的。讓戰鬥聲道在出發前就能接到使用者手勢。
    const battleSfx = inject(BATTLE_SFX);
    effect(() => {
      const preferences = repository.preferences();
      this.audio.setConfig(preferences);
      battleSfx.setConfig(preferences);
    });

    const visibility = () => this.audio.setHidden(document.hidden || !document.hasFocus());
    document.addEventListener('visibilitychange', visibility, options);
    view?.addEventListener('blur', () => this.audio.setHidden(true), options);
    view?.addEventListener('focus', visibility, options);
    const unlock = () => {
      if (!this.unlocked && this.track) {
        visibility();
        this.start();
      }
    };
    document.addEventListener('pointerdown', unlock, options);
    // 只有可用的按鈕會觸發點擊音效。
    document.addEventListener('click', (event) => {
      unlock();
      if (shouldPlayClickTick(event)) this.audio.tick();
    }, { ...options, capture: true });
    document.addEventListener('keydown', (event) => {
      unlock();
      const target = event.target;
      // 路線圖在 window 處理 M 鍵，比此處晚收到事件。不能只靠 defaultPrevented 排除。
      if (event.code !== 'KeyM' || event.repeat || event.altKey || event.ctrlKey || event.metaKey ||
          event.defaultPrevented || event.isComposing || document.querySelector('[data-room-map]') ||
          (target instanceof Element && target.closest('input, textarea, select, [contenteditable]'))) return;
      repository.patch({ muted: !repository.preferences().muted });
    }, options);

    inject(DestroyRef).onDestroy(() => {
      controller.abort();
      this.audio.dispose();
    });
  }

  /** 切換選單曲目並遵守音訊解鎖限制。 */
  useTrack(track: BgmId | null): void {
    this.track = track;
    if (!track) this.audio.stopBgm();
    else if (this.unlocked) this.audio.playBgm(track);
  }

  /** 在允許播放時啟動目前曲目。 */
  start(): void {
    try {
      this.unlocked = true;
      this.track ??= 'title';
      this.audio.unlock();
      this.audio.playBgm(this.track);
    } catch {
      this.unlocked = false;
    }
  }

  /** 停止目前選單音樂以便換場。 */
  stop(): void {
    this.useTrack(null);
  }

  /** 依連續點擊間隔限制介面音效。 */
  playUi(): void {
    if (!this.track || !this.unlocked || performance.now() - this.lastUiSound < 70) return;
    this.lastUiSound = performance.now();
    void this.audio.playSfx(UI_SOUND, 'ui').catch(() => undefined);
  }
}
