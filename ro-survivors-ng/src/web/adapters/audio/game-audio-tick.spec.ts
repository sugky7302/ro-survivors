import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameAudio } from './game-audio';
import { DEFAULT_AUDIO_CONFIG } from './volume';

/** 記錄合成提示音的起始值及頻率或音量變化。 */
function param() {
  return { value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() };
}

describe('GameAudio.tick（原作按鈕點擊音效）', () => {
  const oscillators: { type: string; frequency: ReturnType<typeof param>; connect: ReturnType<typeof vi.fn>; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }[] = [];
  const gains: { gain: ReturnType<typeof param>; connect: ReturnType<typeof vi.fn> }[] = [];
  let audio: GameAudio;

  const fakeCtx = {
    state: 'running' as AudioContextState,
    currentTime: 2,
    destination: {},
    resume: vi.fn(() => Promise.resolve()),
    close: vi.fn(() => Promise.resolve()),
    createGain: vi.fn(() => {
      const g = { gain: param(), connect: vi.fn() };
      gains.push(g);
      return g;
    }),
    createOscillator: vi.fn(() => {
      const o = { type: '', frequency: param(), connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
      oscillators.push(o);
      return o;
    }),
  } as unknown as AudioContext;

  beforeEach(() => {
    oscillators.length = 0;
    gains.length = 0;
    vi.stubGlobal('AudioContext', class {
      /** 回傳測試持有的音訊環境，供核對建立與清理次數。 */
      constructor() { return fakeCtx; }
    });
  });

  afterEach(() => {
    audio?.dispose();
    vi.unstubAllGlobals();
  });

  it('播放 820→520 Hz 的正弦波，40 ms 內下降，60 ms 後停止', () => {
    audio = new GameAudio({ ...DEFAULT_AUDIO_CONFIG, muted: false });
    audio.tick();
    expect(oscillators).toHaveLength(1);
    const osc = oscillators[0]!;
    expect(osc.type).toBe('sine');
    expect(osc.frequency.setValueAtTime).toHaveBeenCalledWith(820, 2);
    expect(osc.frequency.exponentialRampToValueAtTime).toHaveBeenCalledWith(520, 2 + 0.04);
    expect(osc.start).toHaveBeenCalledWith(2);
    expect(osc.stop).toHaveBeenCalledWith(2 + 0.06);
    const envelope = gains.at(-1)!;
    expect(envelope.gain.exponentialRampToValueAtTime).toHaveBeenCalledWith(0.12, 2 + 0.002);
    expect(envelope.gain.exponentialRampToValueAtTime).toHaveBeenCalledWith(1e-4, 2 + 0.045);
  });

  it('靜音或介面音量為 0 時不播放', () => {
    audio = new GameAudio({ ...DEFAULT_AUDIO_CONFIG, muted: true });
    audio.tick();
    audio.dispose();
    audio = new GameAudio({ ...DEFAULT_AUDIO_CONFIG, muted: false, ui: 0 });
    audio.tick();
    expect(oscillators).toHaveLength(0);
  });
});
