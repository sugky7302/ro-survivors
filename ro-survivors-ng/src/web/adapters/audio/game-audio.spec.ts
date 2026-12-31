import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameAudio } from './game-audio';
import { DEFAULT_AUDIO_CONFIG } from './volume';

/** 保留失焦靜音測試需要的媒體元素狀態與方法。 */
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
  let audio: GameAudio;

  /** 模擬背景音樂的播放、暫停與來源重設。 */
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
    /** 登記每次建立的播放器，供測試核對是否重用。 */
    constructor() {
      audioInstances.push(this);
    }
  }

  beforeEach(() => {
    audioInstances = [];
    vi.stubGlobal('Audio', FakeAudio);
  });

  afterEach(() => {
    audio?.dispose();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('分頁切到背景時 BGM 保持播放但輸出為零，回前景恢復原音量', () => {
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    audio = new GameAudio({ ...DEFAULT_AUDIO_CONFIG, master: 0.5, music: 0.8, muteHidden: true });
    audio.playBgm('prontera');
    const el = audioInstances[0];
    expect(el.play).toHaveBeenCalledTimes(1);

    hidden.mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(audio.muted).toBe(true);
    expect(el.muted).toBe(true);
    expect(el.volume).toBe(0);
    expect(el.pause).not.toHaveBeenCalled();

    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(audio.muted).toBe(false);
    expect(el.muted).toBe(false);
    expect(el.volume).toBeCloseTo(0.4);
    expect(el.play).toHaveBeenCalledTimes(1);
  });

  it('遺漏焦點通知後，下次前景手勢恢復音量，但不得解除手動靜音', () => {
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    audio = new GameAudio({ ...DEFAULT_AUDIO_CONFIG, music: 0.4 });
    audio.playBgm('field');
    const bgm = audioInstances[0];
    window.dispatchEvent(new Event('blur'));
    hidden.mockReturnValue(true);
    document.dispatchEvent(new Event('touchend'));
    expect(bgm.muted).toBe(true);
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event('touchend'));
    expect(bgm.muted).toBe(false);
    expect(bgm.volume).toBeCloseTo(0.4);
    audio.setConfig({ ...DEFAULT_AUDIO_CONFIG, muted: true });
    window.dispatchEvent(new Event('blur'));
    document.dispatchEvent(new Event('click'));
    expect(audio.muted).toBe(true);
    expect(bgm.muted).toBe(true);
  });

  it('失焦靜音關閉時，分頁切到背景不靜音 BGM', () => {
    audio = new GameAudio({ ...DEFAULT_AUDIO_CONFIG, muteHidden: false });
    audio.playBgm('prontera');
    window.dispatchEvent(new Event('blur'));
    expect(audio.muted).toBe(false);
    expect(audioInstances[0].muted).toBe(false);
  });

  it('頭目曲目切換會播放新曲目，重複選同一首不中斷', () => {
    audio = new GameAudio();
    audio.playBgm('field');
    const el = audioInstances[0];
    audio.playBgm('boss');
    expect(el.src).toBe('assets/bgm/boss.mp3');
    expect(el.play).toHaveBeenCalledTimes(2);
    expect(el.pause).toHaveBeenCalledTimes(1);
    audio.playBgm('boss');
    expect(el.play).toHaveBeenCalledTimes(2);
    expect(el.pause).toHaveBeenCalledTimes(1);
    audio.playBgm('field');
    expect(el.src).toBe('assets/bgm/field.mp3');
    expect(el.play).toHaveBeenCalledTimes(3);
  });

  it('被瀏覽器拒絕的 BGM 可在手勢後重試同一首曲目', async () => {
    audio = new GameAudio();
    audio.playBgm('field');
    const el = audioInstances[0];
    el.play.mockRejectedValueOnce(new DOMException('requires activation', 'NotAllowedError'));
    audio.playBgm('boss');
    await Promise.resolve();
    expect(el.paused).toBe(true);
    document.dispatchEvent(new Event('click'));
    expect(el.src).toBe('assets/bgm/boss.mp3');
    expect(el.play).toHaveBeenCalledTimes(3);
    expect(el.paused).toBe(false);
  });

  it('音效環境被系統中斷後，回到前景或收到手勢時恢復', async () => {
    const contexts: { state: string; resume: ReturnType<typeof vi.fn> }[] = [];
    class FakeContext {
      state = 'running';
      destination = {};
      resume = vi.fn(() => { this.state = 'running'; return Promise.resolve(); });
      close = vi.fn(() => Promise.resolve());
      createGain = () => ({ gain: { value: 1 }, connect: vi.fn() });
      /** 保留建立的環境，供測試模擬中斷及下一次手勢。 */
      constructor() { contexts.push(this); }
    }
    vi.stubGlobal('AudioContext', FakeContext);
    audio = new GameAudio();
    audio.unlock();
    const ctx = contexts[0];

    ctx.state = 'interrupted';
    window.dispatchEvent(new Event('pageshow'));
    expect(ctx.resume).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    await Promise.resolve();

    ctx.state = 'interrupted';
    document.dispatchEvent(new Event('touchend'));
    expect(ctx.resume).toHaveBeenCalledTimes(2);
  });
});
