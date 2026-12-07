import { DestroyRef, DOCUMENT, effect, inject, Injectable } from '@angular/core';
import { PlayerPreferencesRepository } from '@entities/player-settings';
import { GameAudio, type BgmId } from '@shared/lib/audio';

const UI_SOUND = 'assets/sounds/ef_coin.wav';
const CLICK_TICK_TARGETS = 'button, .ro-btn, [role="tab"], input[type="checkbox"], input[type="radio"], select';
const CLICK_TICK_EXCLUDED = '#touch-ui, #skillbar, [data-nosound]';

@Injectable({ providedIn: 'root' })
export class MenuAudio {
  private readonly audio = new GameAudio();
  private track: BgmId | null = null;
  private unlocked = false;
  private lastUiSound = 0;

  constructor() {
    const document = inject(DOCUMENT);
    const repository = inject(PlayerPreferencesRepository);
    const view = document.defaultView;
    const controller = new AbortController();
    const options = { signal: controller.signal };
    effect(() => this.audio.setConfig(repository.preferences()));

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
    // The original plays a synthesized tick on every enabled button click (soul_linker `pD`/`fD`).
    document.addEventListener('click', (event) => {
      unlock();
      const target = event.target;
      const control = target instanceof Element ? target.closest(CLICK_TICK_TARGETS) : null;
      if (!control || control.closest(CLICK_TICK_EXCLUDED) || (control as HTMLButtonElement).disabled) return;
      this.audio.tick();
    }, { ...options, capture: true });
    document.addEventListener('keydown', (event) => {
      unlock();
      const target = event.target;
      if (event.code !== 'KeyM' || event.repeat || event.altKey || event.ctrlKey || event.metaKey ||
          (target instanceof Element && target.closest('input, textarea, select, [contenteditable]'))) return;
      repository.patch({ muted: !repository.preferences().muted });
    }, options);

    inject(DestroyRef).onDestroy(() => {
      controller.abort();
      this.audio.dispose();
    });
  }

  useTrack(track: BgmId | null): void {
    this.track = track;
    if (!track) this.audio.stopBgm();
    else if (this.unlocked) this.audio.playBgm(track);
  }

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

  stop(): void {
    this.useTrack(null);
  }

  playUi(): void {
    if (!this.track || !this.unlocked || performance.now() - this.lastUiSound < 70) return;
    this.lastUiSound = performance.now();
    void this.audio.playSfx(UI_SOUND, 'ui').catch(() => undefined);
  }
}
