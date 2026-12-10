import { bgmUrl } from './bgm-tracks';
import type { AudioConfig, AudioGroup, BgmId } from './types';
import { DEFAULT_AUDIO_CONFIG, groupVolume } from './volume';

/**
 * 音訊管理器：BGM 用單一循環 `<audio>`，SFX 用 WebAudio。
 * 純 TypeScript，不依賴 Angular；設定由外部注入，不直接讀寫 localStorage。
 */
export class GameAudio {
  private config: AudioConfig;
  private hidden = false;
  private disposed = false;
  private ctx: AudioContext | null = null;
  private resumePending: Promise<void> | null = null;
  private readonly browserEvents = new AbortController();
  private readonly gains = new Map<'music' | 'sfx' | 'ambient' | 'ui', GainNode>();
  private readonly activeVoices = new Map<string, number>();
  private readonly nextSfxAt = new Map<string, number>();
  private bgm: HTMLAudioElement | null = null;
  private currentBgm: BgmId | null = null;
  private readonly preloadedSfx = new Map<string, Promise<ArrayBuffer | null>>();
  private readonly bufferCache = new Map<string, AudioBuffer>();

  constructor(config: AudioConfig = DEFAULT_AUDIO_CONFIG) {
    this.config = config;
    const view = globalThis.window;
    if (!view) return;
    const options = { signal: this.browserEvents.signal };
    const visibility = () => this.setHidden(view.document.hidden || !view.document.hasFocus());
    view.document.addEventListener('visibilitychange', visibility, options);
    view.addEventListener('blur', () => this.setHidden(true), options);
    view.addEventListener('focus', visibility, options);
    const unlock = () => {
      if (!this.ctx || this.ctx.state === 'suspended' || this.bgm?.paused) this.unlock();
    };
    view.addEventListener('pointerdown', unlock, options);
    view.addEventListener('keydown', unlock, options);
  }

  get muted(): boolean {
    return this.config.muted || (this.hidden && this.config.muteHidden);
  }

  setConfig(config: AudioConfig): void {
    this.config = config;
    this.applyVolumes();
  }

  /** 設定是否失焦。背景靜音時 BGM 保留進度，並停止送出新音效。 */
  setHidden(hidden: boolean): void {
    if (this.hidden === hidden) return;
    this.hidden = hidden;
    this.applyVolumes();
  }

  /** 在使用者手勢時呼叫，建立並恢復 AudioContext。 */
  unlock(): void {
    if (this.disposed) return;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) {
        this.applyVolumes();
        return;
      }
      this.ctx = new Ctor();
      for (const group of ['music', 'sfx', 'ambient', 'ui'] as const) {
        const gain = this.ctx.createGain();
        gain.connect(this.ctx.destination);
        this.gains.set(group, gain);
      }
    }
    if (this.ctx.state === 'suspended' && !this.resumePending) {
      this.resumePending = this.ctx.resume().catch(() => undefined).finally(() => {
        this.resumePending = null;
      });
    }
    this.applyVolumes();
  }

  playBgm(id: BgmId): void {
    if (this.disposed) return;
    if (this.currentBgm !== id) {
      this.currentBgm = id;
      if (this.bgm) this.bgm.pause();
      else {
        this.bgm = new Audio();
        this.bgm.loop = true;
      }
      this.bgm.src = bgmUrl(id);
    }
    this.applyVolumes();
  }

  stopBgm(): void {
    this.currentBgm = null;
    if (this.bgm) {
      this.bgm.pause();
      this.bgm.removeAttribute('src');
      this.bgm.load();
    }
  }

  /** 提前取得音效資料。首次播放時再使用已解鎖的 AudioContext 解碼。 */
  preloadSfx(url: string): void {
    if (this.disposed || this.bufferCache.has(url) || this.preloadedSfx.has(url)) return;
    const preload = this.fetchSfx(url).catch(() => null);
    this.preloadedSfx.set(url, preload);
    void preload.then(data => {
      if (!data && this.preloadedSfx.get(url) === preload) this.preloadedSfx.delete(url);
    });
  }

  /** 播放一個 SFX（依 URL 載入並解碼）。
   * 照原作 `playAt`：`volume` 是增益，`limit` 是同時播放上限，`pan` 是立體聲平移。
   * `playbackRate` 改變音高及播放速度。指定 `minIntervalMs` 時，從上次實際起音算起。`voiceKey` 可讓共用素材的提示各自限流。 */
  async playSfx(
    url: string,
    options:
      | Exclude<AudioGroup, 'master' | 'music'>
      | {
          readonly volume?: number;
          readonly limit?: number;
          readonly minIntervalMs?: number;
          readonly voiceKey?: string;
          readonly pan?: number;
          readonly playbackRate?: number;
          readonly group?: Exclude<AudioGroup, 'master' | 'music'>;
        } = 'sfx',
  ): Promise<void> {
    const opts = typeof options === 'string' ? { group: options } : options;
    const { volume = 1, limit = 4, minIntervalMs = 0, voiceKey = url, pan = 0, group = 'sfx', playbackRate } = opts;
    if (this.disposed || this.muted) return;
    // 瀏覽器尚未收到手勢時略過這次音效。之後由正常手勢解鎖。
    if (globalThis.navigator?.userActivation?.hasBeenActive === false) return;
    this.unlock();
    if (this.resumePending) await this.resumePending;
    const ctx = this.ctx;
    if (ctx?.state !== 'running' || this.muted) return;

    // 上限檢查（原作 `const l=this.voices.get(e)??0; if(l>=s) return`）
    if ((this.activeVoices.get(voiceKey) ?? 0) >= limit) return;

    const buffer = await this.loadBuffer(url).catch(() => null);
    if (!buffer || this.disposed || this.muted) return;
    if ((this.activeVoices.get(voiceKey) ?? 0) >= limit) return;
    // 資料解碼完成後才檢查起音時間，避免並行載入讓同音效一起開始。
    const time = ctx.currentTime;
    if (time < (this.nextSfxAt.get(voiceKey) ?? 0)) return;
    if (minIntervalMs > 0) this.nextSfxAt.set(voiceKey, time + minIntervalMs / 1000);
    this.activeVoices.set(voiceKey, (this.activeVoices.get(voiceKey) ?? 0) + 1);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    if (playbackRate !== undefined) source.playbackRate.value = playbackRate;
    const groupGain = this.gains.get(group) ?? ctx.destination;
    let node: AudioNode = groupGain;
    if (volume !== 1) {
      const gain = ctx.createGain();
      gain.gain.value = volume;
      gain.connect(groupGain);
      node = gain;
    }
    if (pan !== 0 && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      panner.connect(node);
      node = panner;
    }
    source.connect(node);
    source.onended = () => {
      const count = this.activeVoices.get(voiceKey) ?? 0;
      if (count <= 1) this.activeVoices.delete(voiceKey);
      else this.activeVoices.set(voiceKey, count - 1);
    };
    source.start();
  }

  /**
   * Short UI click tick, synthesized like the original `tick()`:
   * a sine that falls from 820 Hz to 520 Hz in 40 ms, gain peak 0.12, on the ui group.
   */
  tick(): void {
    if (this.disposed || this.muted || groupVolume(this.config, 'ui') <= 0) return;
    if (globalThis.navigator?.userActivation?.hasBeenActive === false) return;
    this.unlock();
    const ctx = this.ctx;
    const output = this.gains.get('ui');
    if (!ctx || !output) return;
    const play = () => {
      if (this.disposed || this.muted || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(820, t);
      osc.frequency.exponentialRampToValueAtTime(520, t + 0.04);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(1e-4, t);
      gain.gain.exponentialRampToValueAtTime(0.12, t + 0.002);
      gain.gain.exponentialRampToValueAtTime(1e-4, t + 0.045);
      osc.connect(gain);
      gain.connect(output);
      osc.start(t);
      osc.stop(t + 0.06);
    };
    if (this.resumePending) void this.resumePending.then(play);
    else play();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.browserEvents.abort();
    this.stopBgm();
    this.bgm = null;
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
    this.gains.clear();
    this.bufferCache.clear();
    this.preloadedSfx.clear();
    this.nextSfxAt.clear();
  }

  private applyVolumes(): void {
    if (this.bgm && this.currentBgm) {
      this.bgm.volume = this.muted ? 0 : groupVolume(this.config, 'music');
      this.bgm.muted = this.bgm.volume === 0;
      if (this.config.muted) this.bgm.pause();
      else if (this.bgm.paused) void this.bgm.play().catch(() => undefined);
    }
    if (this.ctx) {
      const groups = ['music', 'sfx', 'ambient', 'ui'] as const;
      for (const group of groups) {
        const gain = this.gains.get(group);
        if (gain) gain.gain.value = this.muted ? 0 : groupVolume(this.config, group);
      }
    }
  }

  /** 取得音效資料。請求失敗時由下一次音效事件重試。 */
  private async fetchSfx(url: string): Promise<ArrayBuffer | null> {
    const response = await fetch(url);
    return response.ok ? response.arrayBuffer() : null;
  }

  /** 取用預載資料或即時下載。解碼後由下一次播放重用。 */
  private async loadBuffer(url: string): Promise<AudioBuffer | null> {
    const cached = this.bufferCache.get(url);
    if (cached) return cached;
    const ctx = this.ctx;
    if (!ctx) return null;
    if (!this.preloadedSfx.has(url)) this.preloadSfx(url);
    const data = await this.preloadedSfx.get(url);
    if (!data || this.disposed) return null;
    const ready = this.bufferCache.get(url);
    if (ready) return ready;
    // WebAudio 解碼會移轉 ArrayBuffer。各播放者保留自己的讀本。
    const buffer = await ctx.decodeAudioData(data.slice(0));
    if (!this.disposed) this.bufferCache.set(url, buffer);
    this.preloadedSfx.delete(url);
    return buffer;
  }
}
