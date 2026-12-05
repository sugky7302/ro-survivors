/**
 * assets/manifest.json 載入服務與啟動預載進度管理。
 * 來源：build/soul_linker-JI7_ZzFw.js（manifest.json 載入與 127.0.0.1 併發限制 8）。
 */
import { Injectable, computed, signal } from '@angular/core';
import {
  DEFAULT_ASSET_BASE,
  createConcurrencyLimiter,
  normalizeAssetBase,
  resolveAssetUrl,
} from './asset-url';
import type { AssetManifest } from './manifest.types';

export type FetchLike = (input: string) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;

export interface LoadManifestOptions {
  readonly base?: string;
  readonly version?: string;
  readonly fetchFn?: FetchLike;
}

/** 驗證載入的物件包含 manifest.json 必備頂層區段。 */
export function isAssetManifest(value: unknown): value is AssetManifest {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  const requiredObjects = [
    'sprites',
    'icons',
    'sounds',
    'bgm',
    'maps',
    'characters',
    'items',
    'cards',
    'equipment',
    'str',
    'fxTextures',
  ];
  return (
    requiredObjects.every((key) => typeof record[key] === 'object' && record[key] !== null) &&
    Array.isArray(record['carts'])
  );
}

/** 抓取並驗證 assets/manifest.json。 */
export async function fetchAssetManifest(options: LoadManifestOptions = {}): Promise<AssetManifest> {
  const base = normalizeAssetBase(options.base ?? DEFAULT_ASSET_BASE);
  const query = options.version ? `?v=${encodeURIComponent(options.version)}` : '';
  const url = `${base}manifest.json${query}`;
  const fetcher: FetchLike = options.fetchFn ?? ((input) => fetch(input));
  const response = await fetcher(url);
  if (!response.ok) {
    throw new Error(`無法載入素材清單（HTTP ${response.status}）：${url}`);
  }
  const data = await response.json();
  if (!isAssetManifest(data)) {
    throw new Error('素材清單格式無效，缺少必要區段。');
  }
  return data;
}

/** 判斷目前執行環境是否應啟用本機啟動預載併發上限（8）。 */
export function resolveStartupConcurrency(hostname?: string): number | null {
  const host = hostname ?? (typeof location !== 'undefined' ? location.hostname : '');
  return host === '127.0.0.1' ? 8 : null;
}

/** 依併發策略批次執行啟動預載任務並回報 0..1 進度。 */
export async function runStartupPreload<T>(
  items: readonly T[],
  loader: (item: T) => Promise<void>,
  onProgress?: (ratio: number) => void,
  concurrencyLimit: number | null = resolveStartupConcurrency(),
): Promise<void> {
  if (items.length === 0) {
    onProgress?.(1);
    return;
  }
  let completed = 0;
  const total = items.length;
  const schedule = concurrencyLimit ? createConcurrencyLimiter(concurrencyLimit) : null;
  await Promise.all(
    items.map((item) => {
      const task = async (): Promise<void> => {
        await loader(item);
        completed++;
        onProgress?.(Math.min(1, completed / total));
      };
      return schedule ? schedule(task) : task();
    }),
  );
}

@Injectable({ providedIn: 'root' })
export class AssetManifestService {
  private readonly _manifest = signal<AssetManifest | null>(null);
  private readonly _loading = signal(false);
  private readonly _progress = signal(0);
  private readonly _error = signal<string | null>(null);
  private readonly _base = signal(DEFAULT_ASSET_BASE);

  private pendingLoad: Promise<AssetManifest> | null = null;

  readonly manifest = this._manifest.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly progress = this._progress.asReadonly();
  readonly error = this._error.asReadonly();
  readonly base = this._base.asReadonly();
  readonly ready = computed(() => this._manifest() !== null);

  /** 載入並快取素材總索引；併發呼叫會共用同一個請求。 */
  load(options: LoadManifestOptions = {}): Promise<AssetManifest> {
    const existing = this._manifest();
    if (existing) return Promise.resolve(existing);
    if (this.pendingLoad) return this.pendingLoad;

    const base = normalizeAssetBase(options.base ?? this._base());
    this._base.set(base);
    this._loading.set(true);
    this._error.set(null);
    this._progress.set(0);

    const request = fetchAssetManifest({ ...options, base })
      .then((manifest) => {
        this._manifest.set(manifest);
        this._progress.set(1);
        this._loading.set(false);
        return manifest;
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : '素材清單載入失敗。';
        this._error.set(message);
        this._loading.set(false);
        this.pendingLoad = null;
        throw error;
      });

    this.pendingLoad = request;
    return request;
  }

  /** 更新啟動進度（供外層與額外預載步驟整合）。 */
  setProgress(value: number): void {
    this._progress.set(Math.max(0, Math.min(1, value)));
  }

  /** 以目前素材基底路徑解析相對 URL。 */
  resolveUrl(relativePath: string): string {
    return resolveAssetUrl(relativePath, this._base());
  }

  /** 重置快取狀態（主要供測試或重新載入使用）。 */
  reset(): void {
    this._manifest.set(null);
    this._loading.set(false);
    this._progress.set(0);
    this._error.set(null);
    this.pendingLoad = null;
  }
}
