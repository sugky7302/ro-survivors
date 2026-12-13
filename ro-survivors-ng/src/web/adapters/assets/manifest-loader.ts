/**
 * assets/manifest.json 載入服務與啟動預載進度管理。
 * 來源：build/soul_linker-JI7_ZzFw.js（manifest.json 載入與 127.0.0.1 併發限制 8）。
 */
import { WeaponType } from '@game/characters';
import { Injectable, computed, signal } from '@angular/core';
import {
  DEFAULT_ASSET_BASE,
  createConcurrencyLimiter,
  normalizeAssetBase,
  resolveAssetUrl,
} from './asset-url';
import type { AssetManifest, PersonalCosmeticCatalog } from './manifest.types';

/** 素材載入器使用的最小 HTTP 回應介面，可注入本機替身。 */
export type FetchLike = (input: string) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;

/** 指定素材根目錄、版本與下載方式，供啟動及換局共用。 */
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

/** 驗證個人造型索引包含服裝、髮型、頭飾與背飾四個陣列欄位。 */
export function isPersonalCosmeticCatalog(value: unknown): value is PersonalCosmeticCatalog {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return ['outfit', 'hair', 'headwear', 'robe'].every((key) => Array.isArray(record[key]));
}

/** 以同一個素材基底路徑載入選用的個人造型索引；找不到或格式不符時回傳 null。 */
export async function fetchPersonalCosmeticCatalog(
  options: LoadManifestOptions = {},
): Promise<PersonalCosmeticCatalog | null> {
  const base = normalizeAssetBase(options.base ?? DEFAULT_ASSET_BASE);
  const url = `${base}personal-cosmetics/catalog.json`;
  const fetcher: FetchLike = options.fetchFn ?? ((input) => fetch(input));
  try {
    const response = await fetcher(url);
    if (!response.ok) return null;
    const data = await response.json();
    return isPersonalCosmeticCatalog(data) ? data : null;
  } catch {
    // 個人造型是選用功能，任何載入或解析失敗都靜默略過。
    return null;
  }
}

// 原始刺客素材只發行這三種組合。外部索引和實際路徑由資源包維護。
const LEGACY_DUAL_KEYS = [
  ['단검_단검', `${WeaponType.Dagger}_${WeaponType.Dagger}`],
  ['단검_검', `${WeaponType.Dagger}_${WeaponType.Sword}`],
  ['검_검', `${WeaponType.Sword}_${WeaponType.Sword}`],
] as const;

/** 在載入邊界轉換雙持索引。新舊鍵並存時保留英文鍵的路徑，不改動原始清單。 */
function normalizeDualPaths(paths: Readonly<Record<string, string>>): Readonly<Record<string, string>> {
  const normalized = { ...paths };
  for (const [legacy, key] of LEGACY_DUAL_KEYS) {
    if (!Object.hasOwn(paths, legacy)) continue;
    normalized[key] ??= paths[legacy];
    delete normalized[legacy];
  }
  return normalized;
}

/** 保留其他裝備和造型資料，將各職業與性別的雙持素材轉成遊戲使用的鍵。 */
function normalizeEquipmentManifest(data: AssetManifest): AssetManifest {
  const equipment = data.equipment;
  if (!equipment.dual) return data;
  const dual = Object.fromEntries(Object.entries(equipment.dual).map(([bodyKey, group]) => [
    bodyKey, { m: normalizeDualPaths(group?.m ?? {}), f: normalizeDualPaths(group?.f ?? {}) },
  ]));
  return { ...data, equipment: { ...equipment, dual } };
}

/** 驗證素材索引並轉換雙持鍵。索引缺少個人造型時另載入造型目錄。 */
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
  const manifest = normalizeEquipmentManifest(data);
  // manifest.json 已帶個人造型欄位時以它為準，不再覆蓋。
  if (!manifest.characters.personalCosmetics) {
    const catalog = await fetchPersonalCosmeticCatalog({ ...options, base });
    if (catalog) {
      return { ...manifest, characters: { ...manifest.characters, personalCosmetics: catalog } };
    }
  }
  return manifest;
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
      /** 只在項目成功後遞增完成數，避免提前顯示載入完畢。 */
      const task = async (): Promise<void> => {
        await loader(item);
        completed++;
        onProgress?.(Math.min(1, completed / total));
      };
      return schedule ? schedule(task) : task();
    }),
  );
}

/** 管理應用程式的素材索引與啟動進度。同時載入共用請求，失敗後可重試。 */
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
