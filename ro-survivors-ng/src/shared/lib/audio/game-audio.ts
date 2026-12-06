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
  private readonly gains = new Map<'music' | 'sfx' | 'ambient' | 'ui', GainNode>();
  private readonly activeVoices = new Map<string, number>();
  private bgm: HTMLAudioElement | null = null;
  private currentBgm: BgmId | null = null;
  private readonly bufferCache = new Map<string, AudioBuffer>();

  constructor(config: AudioConfig = DEFAULT_AUDIO_CONFIG) {
    this.config = config;
  }

  get muted(): boolean {
    return this.config.muted || (this.hidden && this.config.muteHidden);
  }

  setConfig(config: AudioConfig): void {
    this.config = config;
    this.applyVolumes();
  }

  /** 設定是否失焦；失焦靜音時會暫停 BGM 並停用 SFX。 */
  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.applyVolumes();
  }

  /** 在使用者手勢時呼叫，建立並恢復 AudioContext。 */
  unlock(): void {
    if (this.disposed) return;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      for (const group of ['music', 'sfx', 'ambient', 'ui'] as const) {
        const gain = this.ctx.createGain();
        gain.connect(this.ctx.destination);
        this.gains.set(group, gain);
      }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
    this.applyVolumes();
  }

  playBgm(id: BgmId): void {
    if (this.disposed) return;
    if (this.currentBgm === id) return;
    this.currentBgm = id;
    if (!this.bgm) {
      this.bgm = new Audio();
      this.bgm.loop = true;
    }
    this.bgm.src = bgmUrl(id);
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

  /** 播放一個 SFX（依 URL 載入並解碼）。
   * 照原作 `playAt`：`volume` 套 GainNode、`limit` 為同一音效同時播放上限（預設 4，結束時減一）、`pan` 為立體聲平移。 */
  async playSfx(
    url: string,
    options:
      | Exclude<AudioGroup, 'master' | 'music'>
      | {
          readonly volume?: number;
          readonly limit?: number;
          readonly pan?: number;
          readonly group?: Exclude<AudioGroup, 'master' | 'music'>;
        } = 'sfx',
  ): Promise<void> {
    const opts = typeof options === 'string' ? { group: options } : options;
    const { volume = 1, limit = 4, pan = 0, group = 'sfx' } = opts;
    if (this.disposed || this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    // 上限檢查（原作 `const l=this.voices.get(e)??0; if(l>=s) return`）
    if ((this.activeVoices.get(url) ?? 0) >= limit) return;

    const buffer = await this.loadBuffer(url).catch(() => null);
    if (!buffer || this.disposed || this.muted) return;
    if ((this.activeVoices.get(url) ?? 0) >= limit) return;
    this.activeVoices.set(url, (this.activeVoices.get(url) ?? 0) + 1);

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const groupGain = this.gains.get(group) ?? this.ctx.destination;
    let node: AudioNode = groupGain;
    if (volume !== 1) {
      const gain = this.ctx.createGain();
      gain.gain.value = volume;
      gain.connect(groupGain);
      node = gain;
    }
    if (pan !== 0 && typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = pan;
      panner.connect(node);
      node = panner;
    }
    source.connect(node);
    source.onended = () => {
      const count = this.activeVoices.get(url) ?? 0;
      if (count <= 1) this.activeVoices.delete(url);
      else this.activeVoices.set(url, count - 1);
    };
    source.start();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopBgm();
    this.bgm = null;
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
    this.gains.clear();
    this.bufferCache.clear();
  }

  private applyVolumes(): void {
    if (this.bgm && this.currentBgm) {
      this.bgm.volume = groupVolume(this.config, 'music');
      this.bgm.muted = this.muted;
      if (this.muted) this.bgm.pause();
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

  private async loadBuffer(url: string): Promise<AudioBuffer | null> {
    const cached = this.bufferCache.get(url);
    if (cached) return cached;
    if (!this.ctx) return null;
    const response = await fetch(url);
    if (!response.ok) return null;
    const arrayBuffer = await response.arrayBuffer();
    const buffer = await this.ctx.decodeAudioData(arrayBuffer);
    this.bufferCache.set(url, buffer);
    return buffer;
  }
}
