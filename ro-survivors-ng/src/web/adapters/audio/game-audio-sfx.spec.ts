import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameAudio } from './game-audio';
import { DEFAULT_AUDIO_CONFIG } from './volume';

/** 記錄增益與連接目標的音訊節點替身。 */
class FakeGainNode {
  gain = { value: 0 };
  connect = vi.fn();
}

/** 記錄左右聲道平移的節點替身。 */
class FakeStereoPanner extends FakeGainNode {
  pan = { value: 0 };
}

/** 模擬 Web Audio 的音檔來源，供起音與聲部測試。 */
class FakeBufferSource {
  playbackRate = { value: 1 };
  buffer: unknown = null;
  onended: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn();
  connect = vi.fn();
}

describe('GameAudio.playSfx 音量／上限／平移（原作 playAt）', () => {
  const sources: FakeBufferSource[] = [];
  const gains: FakeGainNode[] = [];
  let started = 0;
  let audioTime = 0;
  let contextState: AudioContextState;
  let audio: GameAudio;
  const createContext = vi.fn();
  const fetchAudio = vi.fn(() => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) }));

  const fakeCtx = {
    onstatechange: null,
    /** 依測試情境模擬暫停或可播放的環境。 */
    get state() { return contextState; },
    /** 由測試指定起音時間，避免依賴實際時鐘。 */
    get currentTime() { return audioTime; },
    resume: vi.fn(() => {
      contextState = 'running';
      return Promise.resolve();
    }),
    close: vi.fn(() => Promise.resolve()),
    destination: {},
    getOutputTimestamp: vi.fn((): AudioTimestamp => ({})),
    createGain: vi.fn(() => {
      const g = new FakeGainNode();
      gains.push(g);
      return g;
    }),
    createStereoPanner: vi.fn(() => new FakeStereoPanner()),
    createBufferSource: vi.fn(() => {
      const s = new FakeBufferSource();
      s.start = vi.fn(() => { started += 1; });
      sources.push(s);
      return s;
    }),
    decodeAudioData: vi.fn(() => Promise.resolve({})),
  } as unknown as AudioContext;

  beforeEach(() => {
    sources.length = 0;
    gains.length = 0;
    started = 0;
    contextState = 'running';
    audioTime = 0;
    createContext.mockClear();
    fetchAudio.mockClear();
    vi.mocked(fakeCtx.resume).mockClear();
    vi.mocked(fakeCtx.getOutputTimestamp).mockReset().mockReturnValue({});
    vi.stubGlobal('fetch', fetchAudio);
    vi.stubGlobal('AudioContext', class {
      /** 回傳測試持有的音訊環境，供核對建立與清理次數。 */
      constructor() { createContext(); return fakeCtx; }
    });
  });

  afterEach(() => {
    audio?.dispose();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('以輸出時鐘預留接觸時間，靜音時不延後刀光', () => {
    audio = new GameAudio({ ...DEFAULT_AUDIO_CONFIG, muted: false });
    expect(audio.nextImpactAtMs(1000)).toBe(1000);
    audio.unlock();
    audioTime = 0.8;
    vi.mocked(fakeCtx.getOutputTimestamp).mockReturnValue({ contextTime: 0.73, performanceTime: 990 });
    expect(audio.nextImpactAtMs(1000)).toBeCloseTo(1072);
    audio.setConfig({ ...DEFAULT_AUDIO_CONFIG, muted: true });
    expect(audio.nextImpactAtMs(1000)).toBe(1000);
  });

  it('海葵攻擊預載不播放，起音重用預載資料並套用原作音量', async () => {
    audio = new GameAudio({ ...DEFAULT_AUDIO_CONFIG, muted: false });
    const url = 'assets/sounds/hydra_attack.wav';
    audio.preloadSfx(url);
    audio.preloadSfx(url);
    expect(fetchAudio).toHaveBeenCalledTimes(1);
    expect(createContext).not.toHaveBeenCalled();
    expect(started).toBe(0);
    await audio.playSfx(url, { volume: 0.3, limit: 3 });
    expect(fetchAudio).toHaveBeenCalledTimes(1);
    expect(started).toBe(1);
    expect(gains.at(-1)?.gain.value).toBe(0.3);
  });

  it('音調沿用同一個聲部和起音間隔，其他播放維持原音', async () => {
    audio = new GameAudio();
    const url = 'assets/sounds/ef_firehit.wav';
    const options = { voiceKey: 'combo-hit', minIntervalMs: 50, limit: 1 };
    await audio.playSfx(url, { ...options, playbackRate: 1.03 });
    expect(sources[0]?.playbackRate.value).toBe(1.03);
    audioTime = 0.025;
    await audio.playSfx(url, { ...options, playbackRate: 1.06 });
    expect(started).toBe(1);
    sources[0]?.onended?.();
    audioTime = 0.049;
    await audio.playSfx(url, { ...options, playbackRate: 1.06 });
    expect(started).toBe(1);
    audioTime = 0.050;
    await audio.playSfx(url, { ...options, playbackRate: 1.06 });
    await audio.playSfx(url);
    expect(sources.map((source) => source.playbackRate.value)).toEqual([1.03, 1.06, 1]);
  });

  it('同音效第 4 次（上限 3）不播放，結束後可再播放', async () => {
    audio = new GameAudio({ ...DEFAULT_AUDIO_CONFIG, muted: false });
    const url = 'sounds/poring_die.wav';
    for (let i = 0; i < 3; i++) await audio.playSfx(url, { volume: 0.3, limit: 3 });
    expect(started).toBe(3);

    await audio.playSfx(url, { volume: 0.3, limit: 3 });
    expect(started).toBe(3); // 第 4 次被上限擋下

    // 第一個音效結束 → 可再播放
    sources[0]!.onended?.();
    await audio.playSfx(url, { volume: 0.3, limit: 3 });
    expect(started).toBe(4);
  });

  it('以實際起音限制同一聲音至少間隔 40 ms，其他音效仍可播放', async () => {
    audio = new GameAudio();
    const url = 'sounds/ef_coin2.wav';
    const options = { voiceKey: 'gem-pickup', minIntervalMs: 40, limit: 2 };
    await Promise.all([audio.playSfx(url, options), audio.playSfx(url, options)]);
    expect(started).toBe(1);

    audioTime = 0.039;
    await audio.playSfx(url, options);
    expect(started).toBe(1);
    await audio.playSfx(url, { limit: 1 });
    expect(started).toBe(2);

    audioTime = 0.04;
    await audio.playSfx(url, options);
    expect(started).toBe(3);
  });

  it('限制短劍命中起音至少間隔 50 ms，獨立計算三個聲部', async () => {
    audio = new GameAudio();
    const url = 'assets/sounds/hit_fist1.wav';
    const options = { voiceKey: 'dagger-hit', minIntervalMs: 50, limit: 3 };
    await Promise.all([audio.playSfx(url, options), audio.playSfx(url, options)]);
    expect(started).toBe(1);

    audioTime = 0.049;
    await audio.playSfx(url, options);
    expect(started).toBe(1);
    await audio.playSfx(url, { limit: 4 });
    expect(started).toBe(2);

    for (const time of [0.05, 0.11, 0.17]) {
      audioTime = time;
      await audio.playSfx(url, options);
    }
    expect(started).toBe(4);

    sources[0]!.onended?.();
    await audio.playSfx(url, options);
    expect(started).toBe(5);
  });

  it('音量套用到 GainNode', async () => {
    audio = new GameAudio({ ...DEFAULT_AUDIO_CONFIG, muted: false });
    await audio.playSfx('sounds/poring_die.wav', { volume: 0.3, limit: 3 });
    const volGain = gains.find((g) => g.gain.value === 0.3);
    expect(volGain).toBeDefined();
  });

  it('第一下觸控在要求戰鬥音效前解鎖音訊環境', async () => {
    const activation = { hasBeenActive: false, isActive: false };
    vi.stubGlobal('navigator', { userActivation: activation });
    contextState = 'suspended';
    audio = new GameAudio();
    const url = 'assets/sounds/poring_die.wav';
    await audio.playSfx(url);
    expect(createContext).not.toHaveBeenCalled();
    expect(fetchAudio).not.toHaveBeenCalled();
    expect(started).toBe(0);

    activation.hasBeenActive = true;
    activation.isActive = true;
    document.dispatchEvent(new Event('touchend'));
    expect(createContext).toHaveBeenCalledTimes(1);
    expect(fakeCtx.resume).toHaveBeenCalledTimes(1);
    activation.isActive = false;
    await audio.playSfx(url);
    expect(started).toBe(1);
  });

  it('前景恢復仍在等待時，點擊重試解鎖並略過中斷期間累積的音效', async () => {
    const activation = { hasBeenActive: true, isActive: false };
    vi.stubGlobal('navigator', { userActivation: activation });
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    audio = new GameAudio();
    const url = 'assets/sounds/poring_die.wav';
    await audio.playSfx(url);

    let finishResume!: () => void;
    const blocked = new Promise<void>(resolve => { finishResume = resolve; });
    vi.mocked(fakeCtx.resume).mockReturnValueOnce(blocked);
    contextState = 'interrupted' as AudioContextState;
    window.dispatchEvent(new Event('pageshow'));
    const missed = [audio.playSfx(url), audio.playSfx(url)];

    activation.isActive = true;
    document.dispatchEvent(new Event('click'));
    activation.isActive = false;
    finishResume();
    await Promise.all(missed);
    expect(fakeCtx.resume).toHaveBeenCalledTimes(2);
    expect(createContext).toHaveBeenCalledTimes(1);
    expect(started).toBe(1);

    await audio.playSfx(url);
    expect(started).toBe(2);
  });

  it('解碼時遇到暫停即略過該音效，恢復後只播放新音效', async () => {
    audio = new GameAudio();
    let finishDecode!: (buffer: AudioBuffer) => void;
    const decoded = new Promise<AudioBuffer>(resolve => { finishDecode = resolve; });
    let startDecode!: () => void;
    const decoding = new Promise<void>(resolve => { startDecode = resolve; });
    vi.mocked(fakeCtx.decodeAudioData).mockImplementationOnce(() => {
      startDecode();
      return decoded;
    });
    const missed = audio.playSfx('late.wav');
    await decoding;
    contextState = 'suspended';
    finishDecode({} as AudioBuffer);
    await missed;
    expect(started).toBe(0);

    document.dispatchEvent(new Event('click'));
    await audio.playSfx('late.wav');
    expect(started).toBe(1);
  });

  it('中斷時取消已排程的聲部並丟棄跨越中斷的解碼結果', async () => {
    audio = new GameAudio();
    await audio.playSfx('playing.wav');
    let finishDecode!: (buffer: AudioBuffer) => void;
    const decoded = new Promise<AudioBuffer>(resolve => { finishDecode = resolve; });
    let startDecode!: () => void;
    const decoding = new Promise<void>(resolve => { startDecode = resolve; });
    vi.mocked(fakeCtx.decodeAudioData).mockImplementationOnce(() => {
      startDecode();
      return decoded;
    });
    const missed = audio.playSfx('late.wav');
    await decoding;

    contextState = 'interrupted' as AudioContextState;
    fakeCtx.onstatechange?.(new Event('statechange'));
    expect(sources[0].stop).toHaveBeenCalledOnce();
    document.dispatchEvent(new Event('click'));
    finishDecode({} as AudioBuffer);
    await missed;
    expect(started).toBe(1);

    await audio.playSfx('late.wav');
    expect(started).toBe(2);
  });

  it('音效、環境與介面依各自群組播放，變更音量時即時套用至既有節點', async () => {
    audio = new GameAudio();
    await audio.playSfx('ambient.wav', 'ambient');
    await audio.playSfx('ui.wav', 'ui');
    await audio.playSfx('hit.wav', 'sfx');
    const [music, sfx, ambient, ui] = gains;
    expect(sources[0].connect).toHaveBeenCalledWith(ambient);
    expect(sources[1].connect).toHaveBeenCalledWith(ui);
    expect(sources[2].connect).toHaveBeenCalledWith(sfx);
    const config = { ...DEFAULT_AUDIO_CONFIG, master: 0.5, music: 0.2, sfx: 0.4, ambient: 0.6, ui: 0.8 };
    audio.setConfig(config);
    expect([music.gain.value, sfx.gain.value, ambient.gain.value, ui.gain.value]).toEqual([0.1, 0.2, 0.3, 0.4]);
    audio.setConfig({ ...config, muted: true });
    expect(gains.every((gain) => gain.gain.value === 0)).toBe(true);
  });

  it('失焦時壓低 SFX 群組並略過新音效，重新取得焦點後恢復', async () => {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    audio = new GameAudio();
    await audio.playSfx('hit.wav');
    window.dispatchEvent(new Event('blur'));
    expect(gains[1].gain.value).toBe(0);
    await audio.playSfx('hit.wav');
    expect(started).toBe(1);

    window.dispatchEvent(new Event('focus'));
    expect(gains[1].gain.value).toBe(1);
    await audio.playSfx('hit.wav');
    expect(started).toBe(2);
  });

  it('重載時停止舊聲部，忽略舊解碼結果並重設新局的間隔與聲部上限', async () => {
    audio = new GameAudio({ ...DEFAULT_AUDIO_CONFIG, muted: false });
    const options = { voiceKey: 'impact', limit: 1, minIntervalMs: 500 };
    await audio.playSfx('first.wav', options);
    const late = audio.playSfx('late.wav');
    audio.resetSfx();
    await late;
    expect(sources[0].stop).toHaveBeenCalledTimes(1);
    expect(started).toBe(1);
    await audio.playSfx('first.wav', options);
    expect(started).toBe(2);
    audio.dispose();
    audio.dispose();
    expect(sources[1].stop).toHaveBeenCalledTimes(1);
  });
});
