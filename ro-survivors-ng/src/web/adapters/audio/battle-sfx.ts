import { DestroyRef, inject, InjectionToken } from '@angular/core';
import { GameAudio } from './game-audio';

/** 提供整個應用程式共用的戰鬥播放器。場次只重設聲部，應用程式銷毀時才關閉播放器。 */
export const BATTLE_SFX = new InjectionToken<GameAudio>('Battle SFX', {
  providedIn: 'root',
  factory: () => {
    const audio = new GameAudio();
    inject(DestroyRef).onDestroy(() => audio.dispose());
    return audio;
  },
});
