import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameAudio } from './game-audio';
import { DEFAULT_AUDIO_CONFIG } from './volume';

interface FakeAudioElement {
  loop: boolean;
  src: string;
  volume: number;
  muted: boolean;
  paused: boolean;
  play: ReturnType<typeof vi.fn>;
  pause: ReturnType<typeof vi.fn>;
  removeAttribute: ReturnType<typeof vi.fn>;
  load: ReturnType<typeof vi.fn>;
}

describe('GameAudio 失焦靜音', () => {
  let audioInstances: FakeAudioElement[] = [];

  class FakeAudio implements FakeAudioElement {
    loop = false;
    src = '';
    volume = 1;
    muted = false;
    paused = true;
    play = vi.fn(() => {
      this.paused = false;
      return Promise.resolve();
    });
    pause = vi.fn(() => {
      this.paused = true;
    });
    removeAttribute = vi.fn();
    load = vi.fn();
    constructor() {
      audioInstances.push(this);
    }
  }

  beforeEach(() => {
    audioInstances = [];
    vi.stubGlobal('Audio', FakeAudio);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('分頁切到背景時 BGM 靜音，回前景恢復（setHidden）', () => {
    const audio = new GameAudio({ ...DEFAULT_AUDIO_CONFIG, muted: false, muteHidden: true });
    audio.playBgm('prontera');
    const el = audioInstances[0];
    expect(el.play).toHaveBeenCalled();

    audio.setHidden(true);
    expect(audio.muted).toBe(true);
    expect(el.muted).toBe(true);
    expect(el.pause).toHaveBeenCalled();

    audio.setHidden(false);
    expect(audio.muted).toBe(false);
    expect(el.muted).toBe(false);
  });

  it('失焦靜音關閉時，分頁切到背景不靜音 BGM', () => {
    const audio = new GameAudio({ ...DEFAULT_AUDIO_CONFIG, muted: false, muteHidden: false });
    audio.playBgm('prontera');
    audio.setHidden(true);
    expect(audio.muted).toBe(false);
    expect(audioInstances[0].muted).toBe(false);
  });
});
