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
  private readonly browserEvents = new AbortController();
  private readonly gains = new Map<'music' | 'sfx' | 'ambient' | 'ui', GainNode>();
  private generation = 0;
  private readonly sources = new Map<AudioBufferSourceNode, () => void>();
  private readonly activeVoices = new Map<string, number>();
  private readonly nextSfxAt = new Map<string, number>();
  private bgm: HTMLAudioElement | null = null;
  private currentBgm: BgmId | null = null;
  private readonly preloadedSfx = new Map<string, Promise<ArrayBuffer | null>>();
  private readonly earlyImpactSounds = new Set<string>();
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
    /** 前景操作可補回遺漏的焦點事件。手動靜音與各聲道音量仍由玩家設定決定。 */
    const unlock = (event: Event) => {
      if (view.document.hidden) return;
      if (this.hidden && (event.isTrusted || view.document.hasFocus())) this.setHidden(false);
      if (view.navigator.userActivation?.isActive === false) return;
      if (!this.ctx || this.isStalled() || this.bgm?.paused) this.unlock();
    };
    const capture = { ...options, capture: true, passive: true };
    view.document.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse') unlock(event);
    }, capture);
    // 觸控放開時才有使用者啟用。先於場景切換或吞掉事件的操作元件處理。
    for (const type of ['touchend', 'click', 'keydown']) {
      view.document.addEventListener(type, unlock, capture);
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
    if (!ctx || this.disposed || !this.isStalled()) return;
    if (globalThis.document?.hidden) return;
    // WebKit 可讓前一次要求一直等待。新的手勢仍須在當下呼叫 resume。
    void ctx.resume().catch(() => undefined);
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
      const ctx = new Ctor();
      this.ctx = ctx;
      ctx.onstatechange = () => {
        // 停掉已排程的聲部，避免音訊時鐘恢復時補播中斷前的音效。
        if (this.isStalled()) this.resetSfx();
      };
      for (const group of ['music', 'sfx', 'ambient', 'ui'] as const) {
        const gain = ctx.createGain();
        gain.connect(ctx.destination);
        this.gains.set(group, gain);
      }
      if (this.trialImpactMix) this.limitTrialSfx(this.ctx);
      for (const url of this.earlyImpactSounds) void this.loadBuffer(url).catch(() => undefined);
      this.earlyImpactSounds.clear();
    }
    this.resumeEffects();
    this.applyVolumes();
  }

  /** 切換戰鬥聲道的試玩峰值保護。換局前只需指定下一局的設定。 */
  setTrialImpactMix(enabled: boolean): void {
    if (this.disposed || this.trialImpactMix === enabled) return;
    this.trialImpactMix = enabled;
    if (!this.ctx) return;
    if (enabled) this.limitTrialSfx(this.ctx);
    else {
      const gain = this.gains.get('sfx');
      gain?.disconnect();
      gain?.connect(this.ctx.destination);
    }
  }

  /** 在第一個接觸前將短打擊音解碼，以免首擊停在取樣解碼。 */
  prepareTrialImpact(url: string): void {
    this.preloadSfx(url);
    if (this.ctx) void this.loadBuffer(url).catch(() => undefined);
    else this.earlyImpactSounds.add(url);
  }

  /** 依輸出緩衝選擇可排程的起音時間，供特效與音效共用。靜音時立即呈現。 */
  nextImpactAtMs(now: number): number {
    const ctx = this.ctx;
    if (this.muted || ctx?.state !== 'running') return now;
    const stamp = ctx.getOutputTimestamp?.();
    const queuedMs = stamp?.performanceTime && stamp.contextTime !== undefined
      ? stamp.performanceTime - now + (ctx.currentTime - stamp.contextTime) * 1000
      : ((ctx.baseLatency || 0) + (ctx.outputLatency || 0)) * 1000;
    return now + Math.max(0, queuedMs) + 12;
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
   * `playbackRate` 改變音高及播放速度。指定 `minIntervalMs` 時，從上次實際起音算起。
   * 指定 `allowLateStart` 時，超過音訊排程視窗會立即從原始起音播放。`voiceKey` 可讓共用素材的提示各自限流。 */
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
          readonly allowLateStart?: boolean;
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
    if (!this.ctx) this.unlock();
    // 當下無法播放的音效直接略過，以免恢復後播出一串過期的打擊聲。
    const ctx = this.ctx;
    if (ctx?.state !== 'running') return;

    // 上限檢查（原作 `const l=this.voices.get(e)??0; if(l>=s) return`）
    if ((this.activeVoices.get(voiceKey) ?? 0) >= limit) return;

    const buffer = this.bufferCache.get(url) ?? await this.loadBuffer(url).catch(() => null);
    if (!buffer || ctx.state !== 'running' || this.muted || signal?.aborted || generation !== this.generation) return;
    if ((this.activeVoices.get(voiceKey) ?? 0) >= limit) return;
    // 資料解碼完成後才檢查起音時間，避免並行載入讓同音效一起開始。
    const scheduled = audibleAtMs === undefined ? undefined : this.contactAudioTime(ctx, buffer, audibleAtMs, playbackRate ?? 1);
    if (scheduled === null && !opts.allowLateStart) return;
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
    /** 場次取消時停止聲部。 */
    const cancel = () => source.stop();
    /** 聲部退場時解除場次的取消監聽。 */
    const release = () => signal?.removeEventListener('abort', cancel);
    signal?.addEventListener('abort', cancel, { once: true });
    source.onended = () => {
      release();
      // 換局後延遲抵達的 ended 不可扣除新局聲部。
      if (!this.sources.delete(source)) return;
      const count = this.activeVoices.get(voiceKey) ?? 0;
      if (count <= 1) this.activeVoices.delete(voiceKey);
      else this.activeVoices.set(voiceKey, count - 1);
    };
    if (scheduled) source.start(scheduled.start, scheduled.offset);
    else source.start();
    if (stopAt !== undefined) source.stop(stopAt);
    this.sources.set(source, release);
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
    if (!this.ctx) this.unlock();
    const ctx = this.ctx;
    const output = this.gains.get('ui');
    if (ctx?.state !== 'running' || !output) return;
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
  }

  /** 換局時停止目前聲部並使待解碼的播放要求失效，保留可跨局重用的音檔快取。 */
  resetSfx(): void {
    this.generation++;
    for (const [source, release] of this.sources) {
      release();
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
    if (this.ctx) {
      this.ctx.onstatechange = null;
      void this.ctx.close().catch(() => undefined);
    }
    this.ctx = null;
    this.gains.clear();
    this.bufferCache.clear();
    this.preloadedSfx.clear();
    this.earlyImpactSounds.clear();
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
