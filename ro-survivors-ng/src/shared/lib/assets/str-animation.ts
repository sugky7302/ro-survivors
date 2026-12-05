/**
 * RO STR 特效動畫（assets/str/star/str.json）資料取樣與按需貼圖載入器。
 * 來源：build/soul_linker-JI7_ZzFw.js（this.strs 預載中繼資料、播放時延遲載入圖層貼圖）、
 * 參考 my-ro-survivors/src/shared/lib/str-animation/sample-str.ts 與 load-str.ts。
 */
import { DEFAULT_ASSET_BASE, resolveAssetUrl } from './asset-url';
import type { FetchLike } from './manifest-loader';
import type { AssetManifest } from './manifest.types';

export interface StrKey {
  readonly f: number;
  readonly t: number;
  readonly pos: readonly number[];
  readonly xy: readonly number[];
  readonly uv?: readonly number[];
  readonly a: number;
  readonly c: readonly number[];
  readonly ani?: number;
  readonly af?: number;
  readonly d?: number;
  readonly add?: boolean;
}

export interface StrLayer {
  readonly tex: readonly string[];
  readonly keys: readonly StrKey[];
}

export interface StrAnimationData {
  readonly fps: number;
  readonly maxKey: number;
  readonly layers: readonly StrLayer[];
}

export interface StrLayerPose {
  readonly visible: boolean;
  readonly texture: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly rotation: number;
  readonly color: number;
  readonly opacity: number;
  readonly additive: boolean;
}

export interface StrEffectMetadata {
  readonly id: string;
  readonly data: StrAnimationData;
  readonly textureUrls: readonly (readonly string[])[];
}

export interface StrAnimationAsset {
  readonly id: string;
  readonly data: StrAnimationData;
  readonly images: readonly (readonly HTMLImageElement[])[];
}

function clamp(value: number, maximum = 255): number {
  return Math.max(0, Math.min(maximum, value));
}

/** 取樣單一 STR 圖層在指定影格（frame）的姿態；t=0 為基準影格，t=1 為每影格增量。 */
export function sampleStrLayer(layer: StrLayer, frame: number): StrLayerPose | null {
  if (layer.tex.length === 0 || !Number.isFinite(frame) || frame < 0) return null;

  let base: StrKey | undefined;
  let delta: StrKey | undefined;
  for (const key of layer.keys) {
    if (key.f > frame) break;
    if (key.t === 0) {
      base = key;
      delta = undefined;
    } else if (base && key.f === base.f) {
      delta = key;
    }
  }

  if (!base || (!delta && frame - base.f >= 1)) return null;

  const progress = delta ? frame - base.f : 0;
  const sample = (field: 'pos' | 'xy' | 'c', index: number): number =>
    (base[field][index] ?? 0) + (delta?.[field][index] ?? 0) * progress;

  const left = sample('xy', 0);
  const right = sample('xy', 1);
  const top = sample('xy', 4);
  const bottom = sample('xy', 7);

  let texture = base.af ?? 0;
  const mode = delta?.ani ?? 0;
  const change = (delta?.d ?? 0) * progress;
  if (mode === 1) texture += (delta?.af ?? 0) * progress;
  if (mode === 2) texture = Math.min(texture + change, layer.tex.length - 1);
  if (mode === 3) texture = (texture + change) % layer.tex.length;
  if (mode === 4) {
    texture = (((texture - change) % layer.tex.length) + layer.tex.length) % layer.tex.length;
  }

  const red = Math.round(clamp(sample('c', 0)));
  const green = Math.round(clamp(sample('c', 1)));
  const blue = Math.round(clamp(sample('c', 2)));
  const opacity = clamp(sample('c', 3), 255) / 255;

  return {
    visible: opacity > 0.01,
    texture: Math.floor(clamp(texture, layer.tex.length - 1)),
    x: sample('pos', 0) - 320 + (left + right) / 2,
    y: sample('pos', 1) - 320 + (top + bottom) / 2,
    width: right - left,
    height: bottom - top,
    rotation: ((base.a + (delta?.a ?? 0) * progress) * Math.PI) / 180,
    color: (red << 16) | (green << 8) | blue,
    opacity,
    additive: Boolean(base.add),
  };
}

/** 計算 STR 特效總播放秒數。 */
export function strAnimationDuration(data: StrAnimationData): number {
  const lastFrame = Math.max(
    0,
    ...data.layers.map((layer) => layer.keys[layer.keys.length - 1]?.f ?? 0),
  );
  return lastFrame / Math.max(1, data.fps);
}

/** 取樣全部 STR 圖層在指定秒數的姿態清單。 */
export function sampleStrAnimation(
  data: StrAnimationData,
  seconds: number,
): Array<StrLayerPose | null> {
  const frame = seconds * data.fps;
  return data.layers.map((layer) => sampleStrLayer(layer, frame));
}

function decodeTextureImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.src = url;
    if (typeof image.decode === 'function') {
      image.decode().then(() => resolve(image), reject);
      return;
    }
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`無法載入 STR 貼圖：${url}`));
  });
}

/**
 * STR 特效載入器：支援先預載 str.json 中繼資料，於播放時再按需載入圖層貼圖並對併發去重。
 */
export class StrAssetLoader {
  private readonly metadataCache = new Map<string, Promise<StrEffectMetadata>>();
  private readonly textureAssetCache = new Map<string, Promise<StrAnimationAsset>>();

  constructor(
    private readonly fetchFn: FetchLike = (input) => fetch(input),
    private readonly imageLoader: (url: string) => Promise<HTMLImageElement> = decodeTextureImage,
  ) {}

  /** 預載 STR 的 str.json 中繼資料與貼圖 URL 清單（不下載 PNG）。 */
  preloadMetadata(
    manifest: AssetManifest,
    strId: string,
    base: string = DEFAULT_ASSET_BASE,
  ): Promise<StrEffectMetadata> {
    const key = `${base}|${strId}`;
    const existing = this.metadataCache.get(key);
    if (existing) return existing;

    const relativePath = manifest.str[strId];
    if (!relativePath) {
      return Promise.reject(new Error(`找不到 STR 特效索引：${strId}`));
    }

    const url = resolveAssetUrl(relativePath, base);
    const folder = relativePath.includes('/')
      ? relativePath.slice(0, relativePath.lastIndexOf('/') + 1)
      : '';

    const pending = this.fetchFn(url)
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`無法載入 STR 資料（HTTP ${response.status}）：${url}`);
        }
        const data = (await response.json()) as Partial<StrAnimationData>;
        if (!Number.isFinite(data.fps) || (data.fps ?? 0) <= 0 || !Array.isArray(data.layers)) {
          throw new Error(`STR 特效格式無效：${strId}`);
        }
        const validated: StrAnimationData = {
          fps: data.fps as number,
          maxKey: typeof data.maxKey === 'number' ? data.maxKey : 0,
          layers: data.layers as readonly StrLayer[],
        };
        const textureUrls = validated.layers.map((layer) =>
          layer.tex.map((texName) => resolveAssetUrl(`${folder}${texName}`, base)),
        );
        return { id: strId, data: validated, textureUrls };
      })
      .catch((error: unknown) => {
        this.metadataCache.delete(key);
        throw error;
      });

    this.metadataCache.set(key, pending);
    return pending;
  }

  /** 按需載入 STR 全部圖層貼圖（同貼圖 URL 與同特效 ID 皆去重）。 */
  loadAnimation(
    manifest: AssetManifest,
    strId: string,
    base: string = DEFAULT_ASSET_BASE,
  ): Promise<StrAnimationAsset> {
    const key = `${base}|${strId}`;
    const existing = this.textureAssetCache.get(key);
    if (existing) return existing;

    const pending = this.preloadMetadata(manifest, strId, base)
      .then(async (meta) => {
        const urlPromises = new Map<string, Promise<HTMLImageElement>>();
        const loadUnique = (url: string): Promise<HTMLImageElement> => {
          let promise = urlPromises.get(url);
          if (!promise) {
            promise = this.imageLoader(url);
            urlPromises.set(url, promise);
          }
          return promise;
        };

        const images = await Promise.all(
          meta.textureUrls.map((layerUrls) => Promise.all(layerUrls.map(loadUnique))),
        );
        return { id: meta.id, data: meta.data, images };
      })
      .catch((error: unknown) => {
        this.textureAssetCache.delete(key);
        throw error;
      });

    this.textureAssetCache.set(key, pending);
    return pending;
  }

  /** 清除全部中繼資料與貼圖快取。 */
  clear(): void {
    this.metadataCache.clear();
    this.textureAssetCache.clear();
  }
}

export const sharedStrLoader = new StrAssetLoader();
