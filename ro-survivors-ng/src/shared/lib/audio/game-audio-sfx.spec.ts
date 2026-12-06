import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameAudio } from './game-audio';
import { DEFAULT_AUDIO_CONFIG } from './volume';

class FakeGainNode {
  gain = { value: 0 };
  connect = vi.fn();
}

class FakeStereoPanner extends FakeGainNode {
  pan = { value: 0 };
}

class FakeBufferSource {
  buffer: unknown = null;
  onended: (() => void) | null = null;
  start = vi.fn();
  connect = vi.fn();
}

describe('GameAudio.playSfx 音量／上限／平移（原作 playAt）', () => {
  const sources: FakeBufferSource[] = [];
  const gains: FakeGainNode[] = [];
  let started = 0;

  const fakeCtx = {
    state: 'running',
    resume: vi.fn(() => Promise.resolve()),
    destination: {},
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
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) })));
    vi.stubGlobal('AudioContext', class { constructor() { return fakeCtx; } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('同音效第 4 次（上限 3）不播放，結束後可再播放', async () => {
    const audio = new GameAudio({ ...DEFAULT_AUDIO_CONFIG, muted: false });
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

  it('音量套用到 GainNode', async () => {
    const audio = new GameAudio({ ...DEFAULT_AUDIO_CONFIG, muted: false });
    await audio.playSfx('sounds/poring_die.wav', { volume: 0.3, limit: 3 });
    const volGain = gains.find((g) => g.gain.value === 0.3);
    expect(volGain).toBeDefined();
  });
});
