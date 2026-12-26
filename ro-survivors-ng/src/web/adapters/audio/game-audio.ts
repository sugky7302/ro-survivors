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
  private generation = 0;
  private readonly sources = new Set<AudioBufferSourceNode>();
  private readonly activeVoices = new Map<string, number>();
  private readonly nextSfxAt = new Map<string, number>();
  private bgm: HTMLAudioElement | null = null;
  private currentBgm: BgmId | null = null;
  private readonly preloadedSfx = new Map<string, Promise<ArrayBuffer | null>>();
  private readonly bufferCache = new Map<string, AudioBuffer>();
  private readonly sfxOnsets = new WeakMap<AudioBuffer, number>();
  private trialImpactMix = false;

  /** 監聽視窗焦點及解鎖手勢。擁有者離場時須呼叫 dispose。 */
  constructor(config: AudioConfig = DEFAULT_AUDIO_CONFIG) {
    this.config = config;
    const view = globalThis.window;
    if (!view) return;
    const options = { signal: this.browserEvents.signal };
    /** 頁面不可見或視窗失焦時套用背景靜音偏好。 */
    const visibility = () => {
      this.setHidden(view.document.hidden || !view.document.hasFocus());
      this.resumeEffects();
    };
    view.document.addEventListener('visibilitychange', visibility, options);
    view.addEventListener('pageshow', visibility, options);
    view.addEventListener('blur', () => this.setHidden(true), options);
    view.addEventListener('focus', visibility, options);
    /** 只在瀏覽器尚未允許播放時再次利用使用者手勢解鎖。 */
    const unlock = () => {
      if (!this.ctx || this.isStalled() || this.bgm?.paused) this.unlock();
    };
    view.addEventListener('pointerdown', unlock, options);
    view.addEventListener('keydown', unlock, options);
    // Safari 被來電或其他 App 打斷後，需要新的手勢才能恢復。
    // 用捕獲階段，避免被按鈕的事件攔截而收不到。
    for (const type of ['touchend', 'click', 'keydown']) {
      view.document.addEventListener(type, () => this.resumeEffects(), { ...options, capture: true, passive: true });
    }
  }

  /** 音效環境被瀏覽器暫停或被系統中斷（Safari 的 `interrupted`）。 */
  private isStalled(): boolean {
    const state: string | undefined = this.ctx?.state;
    return state === 'suspended' || state === 'interrupted';
  }

  /** 回到前景或收到新手勢時，嘗試恢復被暫停或中斷的音效環境。失敗時等下一次手勢。 */
  private resumeEffects(): void {
    const ctx = this.ctx;
    if (!ctx || this.disposed || this.resumePending || !this.isStalled()) return;
    if (globalThis.document?.hidden) return;
    this.resumePending = ctx.resume().catch(() => undefined).finally(() => {
      if (this.ctx === ctx) this.resumePending = null;
    });
  }

  /** 合併手動靜音與背景靜音的即時狀態。 */
  get muted(): boolean {
    return this.config.muted || (this.hidden && this.config.muteHidden);
  }

  /** 立即同步正在播放的背景音樂及各聲道增益。 */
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
      if (this.trialImpactMix) this.limitTrialSfx(this.ctx);
    }
    this.resumeEffects();
    this.applyVolumes();
  }

  /** 由試玩按鈕提供可信手勢。WebKit 已中斷的環境重新建立，避免沿用未完成的解鎖。 */
  unlockTrialGesture(): void {
    if (this.disposed || navigator.userActivation?.isActive === false) return;
    const context = this.ctx;
    if ((context?.state as string | undefined) === 'interrupted' && context) {
      this.resetSfx();
      this.ctx = null;
      this.resumePending = null;
      this.gains.clear();
      void context.close().catch(() => undefined);
    }
    this.unlock();
  }

  /** 啟用樣板專用的 SFX 峰值保護。音樂、介面和原有增益仍分開計算。 */
  useTrialImpactMix(): void {
    if (this.disposed || this.trialImpactMix) return;
    this.trialImpactMix = true;
    if (this.ctx) this.limitTrialSfx(this.ctx);
  }

  /** 在第一個接觸前將短打擊音解碼，以免首擊停在取樣解碼。 */
  prepareTrialImpact(url: string): void {
    this.preloadSfx(url);
    if (this.ctx) void this.loadBuffer(url).catch(() => undefined);
  }

  /** 先壓縮密集聲部，再以平滑曲線收斂超峰值訊號。只接在樣板的戰鬥聲道。 */
  private limitTrialSfx(ctx: AudioContext): void {
    const gain = this.gains.get('sfx');
    if (!gain) return;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -12;
    compressor.knee.value = 10;
    compressor.ratio.value = 16;
    compressor.attack.value = 0.001;
    compressor.release.value = 0.09;
    const ceiling = ctx.createWaveShaper();
    ceiling.curve = Float32Array.from({ length: 2_049 }, (_, index) => {
      const x = index / 1_024 - 1;
      const over = Math.max(0, Math.abs(x) - 0.65);
      return Math.sign(x) * (Math.min(Math.abs(x), 0.65) + 0.24 * Math.tanh(over / 0.24));
    });
    gain.disconnect();
    gain.connect(compressor).connect(ceiling).connect(ctx.destination);
  }

  /** 重用單一循環播放器，同一首曲目保留播放位置。 */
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

  /** 暫停背景音樂並解除媒體來源，允許後續重新選曲。 */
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
          readonly audibleAtMs?: number;
          readonly maxDurationMs?: number;
          readonly signal?: AbortSignal;
          readonly group?: Exclude<AudioGroup, 'master' | 'music'>;
        } = 'sfx',
  ): Promise<void> {
    const generation = this.generation;
    const opts = typeof options === 'string' ? { group: options } : options;
    const { volume = 1, limit = 4, minIntervalMs = 0, voiceKey = url, pan = 0, group = 'sfx', playbackRate, audibleAtMs, maxDurationMs, signal } = opts;
    if (this.disposed || this.muted || signal?.aborted) return;
    // 瀏覽器尚未收到手勢時略過這次音效。之後由正常手勢解鎖。
    if (globalThis.navigator?.userActivation?.hasBeenActive === false) return;
    this.unlock();
    if (this.resumePending) await this.resumePending;
    const ctx = this.ctx;
    if (ctx?.state !== 'running' || this.muted || generation !== this.generation) return;

    // 上限檢查（原作 `const l=this.voices.get(e)??0; if(l>=s) return`）
    if ((this.activeVoices.get(voiceKey) ?? 0) >= limit) return;

    const buffer = await this.loadBuffer(url).catch(() => null);
    if (!buffer || this.disposed || this.muted || signal?.aborted || generation !== this.generation) return;
    if ((this.activeVoices.get(voiceKey) ?? 0) >= limit) return;
    // 資料解碼完成後才檢查起音時間，避免並行載入讓同音效一起開始。
    const scheduled = audibleAtMs === undefined ? undefined : this.contactAudioTime(ctx, buffer, audibleAtMs, playbackRate ?? 1);
    if (scheduled === null) return;
    const time = scheduled?.start ?? ctx.currentTime;
    if (time < (this.nextSfxAt.get(voiceKey) ?? 0)) return;
    if (minIntervalMs > 0) this.nextSfxAt.set(voiceKey, time + minIntervalMs / 1000);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    if (playbackRate !== undefined) source.playbackRate.value = playbackRate;
    const groupGain = this.gains.get(group) ?? ctx.destination;
    let node: AudioNode = groupGain;
    const duration = scheduled && maxDurationMs !== undefined
      ? Math.min(maxDurationMs / 1000, (buffer.duration - scheduled.offset) / (playbackRate ?? 1)) : undefined;
    if (duration !== undefined && duration <= 0) return;
    const stopAt = duration === undefined ? undefined : time + duration;
    if (volume !== 1 || stopAt !== undefined) {
      const gain = ctx.createGain();
      gain.gain.value = volume;
      if (stopAt !== undefined) {
        // 攻擊間距縮短時讓前一聲自然收尾，保留聲部給下一次接觸。
        gain.gain.setValueAtTime(volume, Math.max(time, stopAt - 0.015));
        gain.gain.linearRampToValueAtTime(0, stopAt);
      }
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
    const cancel = () => source.stop();
    signal?.addEventListener('abort', cancel, { once: true });
    source.onended = () => {
      signal?.removeEventListener('abort', cancel);
      // 換局後延遲抵達的 ended 不可扣除新局聲部。
      if (!this.sources.delete(source)) return;
      const count = this.activeVoices.get(voiceKey) ?? 0;
      if (count <= 1) this.activeVoices.delete(voiceKey);
      else this.activeVoices.set(voiceKey, count - 1);
    };
    if (scheduled) source.start(scheduled.start, scheduled.offset);
    else source.start();
    if (stopAt !== undefined) source.stop(stopAt);
    this.sources.add(source);
    this.activeVoices.set(voiceKey, (this.activeVoices.get(voiceKey) ?? 0) + 1);
  }

  /** 將可聽起音映射到音訊輸出時鐘。錯過整個起音窗口時略過音效。 */
  private contactAudioTime(
    ctx: AudioContext, buffer: AudioBuffer, audibleAtMs: number, rate: number,
  ): { start: number; offset: number } | null {
    const stamp = ctx.getOutputTimestamp?.();
    const desired = stamp?.performanceTime && stamp.contextTime !== undefined
      ? stamp.contextTime + (audibleAtMs - stamp.performanceTime) / 1000
      : ctx.currentTime + (audibleAtMs - performance.now()) / 1000 - ctx.baseLatency - (ctx.outputLatency || 0);
    if (desired < ctx.currentTime - 0.025) return null;
    const nominal = desired - this.audibleOnset(buffer) / rate;
    const start = Math.max(ctx.currentTime, nominal);
    return { start, offset: Math.max(0, start - nominal) * rate };
  }

  /** 快取素材達到峰值 2.5% 的時間，保留原波形並補償安靜的檔頭。 */
  private audibleOnset(buffer: AudioBuffer): number {
    const cached = this.sfxOnsets.get(buffer);
    if (cached !== undefined) return cached;
    let earliest = buffer.length;
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      const wave = buffer.getChannelData(channel);
      let peak = 0;
      for (const sample of wave) peak = Math.max(peak, Math.abs(sample));
      const threshold = Math.max(0.001, peak * 0.025);
      const index = wave.findIndex(sample => Math.abs(sample) >= threshold);
      if (index >= 0) earliest = Math.min(earliest, index);
    }
    const onset = earliest === buffer.length ? 0 : earliest / buffer.sampleRate;
    this.sfxOnsets.set(buffer, onset);
    return onset;
  }

  /** 在介面聲道合成短促的降頻提示音，靜音或尚未解鎖時略過。 */
  tick(): void {
    if (this.disposed || this.muted || groupVolume(this.config, 'ui') <= 0) return;
    if (globalThis.navigator?.userActivation?.hasBeenActive === false) return;
    this.unlock();
    const ctx = this.ctx;
    const output = this.gains.get('ui');
    if (!ctx || !output) return;
    /** 環境恢復後重新檢查靜音狀態，避免離場後發聲。 */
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

  /** 換局時停止目前聲部並使待解碼的播放要求失效，保留可跨局重用的音檔快取。 */
  resetSfx(): void {
    this.generation++;
    for (const source of this.sources) {
      source.onended = null;
      source.stop?.();
    }
    this.sources.clear();
    this.activeVoices.clear();
    this.nextSfxAt.clear();
  }

  /** 宿主銷毀時停止播放並解除全部瀏覽器監聽。重複呼叫不會再次關閉音訊環境。 */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.browserEvents.abort();
    this.resetSfx();
    this.stopBgm();
    this.bgm = null;
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
    this.gains.clear();
    this.bufferCache.clear();
    this.preloadedSfx.clear();
  }

  /** 依失焦與音量偏好同步 HTML 音樂及 Web Audio 聲道。 */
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
