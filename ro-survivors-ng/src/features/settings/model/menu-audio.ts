import { DestroyRef, DOCUMENT, effect, inject, Injectable } from '@angular/core';
import { PlayerPreferencesRepository } from '@entities/player-settings';
import { GameAudio } from '@shared/lib/audio';

@Injectable({ providedIn: 'root' })
export class MenuAudio {
  private readonly audio = new GameAudio();
  private active = false;

  constructor() {
    const document = inject(DOCUMENT);
    const repository = inject(PlayerPreferencesRepository);
    const controller = new AbortController();
    effect(() => {
      const muted = this.audio.muted;
      this.audio.setConfig(repository.preferences());
      if (muted && !this.audio.muted) this.resume();
    });
    const visibility = () => {
      const muted = this.audio.muted;
      this.audio.setHidden(document.hidden);
      if (muted && !this.audio.muted) this.resume();
    };
    document.addEventListener('visibilitychange', visibility, { signal: controller.signal });
    document.addEventListener(
      'keydown',
      (event) => {
        const target = event.target;
        if (
          event.code !== 'KeyM' ||
          event.repeat ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey ||
          (target instanceof Element &&
            target.closest('input, textarea, select, [contenteditable]'))
        )
          return;
        repository.patch({ muted: !repository.preferences().muted });
      },
      { signal: controller.signal },
    );
    inject(DestroyRef).onDestroy(() => {
      controller.abort();
      this.audio.dispose();
    });
  }

  start(): void {
    try {
      this.audio.unlock();
      this.audio.playBgm('title');
      this.active = true;
    } catch {
      // 音訊裝置未就緒時，選角仍可使用。
    }
  }

  stop(): void {
    this.active = false;
    this.audio.stopBgm();
  }

  private resume(): void {
    if (!this.active) return;
    this.audio.stopBgm();
    this.audio.playBgm('title');
  }
}
