/**
 * 精靈圖集與 256 色調色盤（.pal.png）即時置換載入器。
 * 來源：build/soul_linker-JI7_ZzFw.js（C0 / rV / Eh WeakRef 快取 / jc 逾時清理）、
 * 參考 my-ro-survivors/src/shared/lib/sprite-assets/load-sprite.ts。
 */
import { DEFAULT_ASSET_BASE, resolveAssetUrl } from './asset-url';
import { renderPersonalSprite, type PersonalSpriteSource } from '@renderer/preview';
import type { SpriteAsset, SpriteData } from '@renderer';
export type { SpriteActionData, SpriteAsset, SpriteData, SpriteFrameEntry } from '@renderer';

/** 共用素材庫的已解碼圖像與選用色盤。 */
interface StandardSpriteSource {
  readonly data: SpriteData;
  readonly image: HTMLImageElement;
  readonly palette?: HTMLImageElement;
}

/** 個人圖集保持原始切片，直到所選造型第一次載入。 */
interface ImportedSpriteSource {
  readonly personal: PersonalSpriteSource;
  readonly image: HTMLImageElement;
  readonly indexed?: HTMLImageElement;
}

/** 原始圖集共同使用同一組載入快取。 */
type RawSpriteSource = StandardSpriteSource | ImportedSpriteSource;

/** 保留共用素材的載入結果與快取期限。 */
interface TimedSourceEntry {
  readonly promise: Promise<RawSpriteSource>;
  timer: ReturnType<typeof setTimeout> | null;
}

/**
 * 將索引色像素陣列套用指定 256 色調色盤列（每色 4 bytes RGBA）。
 * 透明度為 0 的像素保持透明，非透明像素依 R 通道作為色盤索引置換 RGB 並設 alpha 為 255。
 */
export function applyPaletteRow(
  indexPixels: Uint8ClampedArray,
  paletteRowColors: Uint8ClampedArray,
): Uint8ClampedArray {
  const output = new Uint8ClampedArray(indexPixels.length);
  for (let offset = 0; offset < indexPixels.length; offset += 4) {
    const alpha = indexPixels[offset + 3] ?? 0;
    if (alpha === 0) continue;
    const colorIndex = (indexPixels[offset] ?? 0) * 4;
    output[offset] = paletteRowColors[colorIndex] ?? 0;
    output[offset + 1] = paletteRowColors[colorIndex + 1] ?? 0;
    output[offset + 2] = paletteRowColors[colorIndex + 2] ?? 0;
    output[offset + 3] = 255;
  }
  return output;
}

/** 將調色盤列號夾限在有效範圍內。 */
export function clampPaletteRow(row: number, totalRows: number): number {
  if (totalRows <= 0 || !Number.isFinite(row)) return 0;
  return Math.max(0, Math.min(totalRows - 1, Math.floor(row)));
}

/** 解碼精靈來源影像，失敗時拒絕載入。 */
function decodeImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.src = src;
    if (typeof image.decode === 'function') {
      image.decode().then(() => resolve(image), reject);
      return;
    }
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`無法載入圖片：${src}`));
  });
}

/** 將指定色盤套用到獨立畫布，保留共用原圖。 */
function renderPaletteCanvas(
  source: HTMLImageElement,
  palette: HTMLImageElement,
  paletteRow: number,
): HTMLCanvasElement {
  const paletteCanvas = document.createElement('canvas');
  paletteCanvas.width = palette.width;
  paletteCanvas.height = palette.height;
  const paletteContext = paletteCanvas.getContext('2d', { willReadFrequently: true });
  if (!paletteContext) {
    throw new Error('無法建立調色盤 2D 畫布。');
  }
  paletteContext.drawImage(palette, 0, 0);
  const clampedRow = clampPaletteRow(paletteRow, palette.height);
  const paletteRowColors = paletteContext.getImageData(0, clampedRow, palette.width, 1).data;

  const outputCanvas = document.createElement('canvas');
  outputCanvas.width = source.width;
  outputCanvas.height = source.height;
  const context = outputCanvas.getContext('2d', { willReadFrequently: true });
  if (!context) {
    throw new Error('無法建立精靈 2D 畫布。');
  }
  context.drawImage(source, 0, 0);
  const sourceImageData = context.getImageData(0, 0, source.width, source.height);
  const recolored = applyPaletteRow(sourceImageData.data, paletteRowColors);
  const resultData = new ImageData(new Uint8ClampedArray(recolored), source.width, source.height);
  context.putImageData(resultData, 0, 0);
  return outputCanvas;
}

/**
 * 精靈與染色部件快取載入器。
 * 來源像素暫存於逾時清理表，染色完成之畫布透過 WeakRef 快取以減少記憶體佔用。
 */
export class SpriteAssetLoader {
  private readonly rawSources = new Map<string, TimedSourceEntry>();
  private readonly renderedCache = new Map<string, Promise<SpriteAsset> | WeakRef<SpriteAsset>>();

  /** 設定原圖可重用的毫秒數。 */
  constructor(private readonly sourceTtlMs: number = 30_000) {}

  /** 載入精靈 JSON 與圖片，若有 .pal.png 則依 paletteRow 進行換色。 */
  load(
    jsonRelativePath: string,
    paletteRow = 0,
    base: string = DEFAULT_ASSET_BASE,
  ): Promise<SpriteAsset> {
    const normalizedPath = jsonRelativePath.endsWith('.json')
      ? jsonRelativePath
      : `${jsonRelativePath}.json`;
    const cacheKey = `${base}|${normalizedPath}#${paletteRow}`;
    const existing = this.renderedCache.get(cacheKey);
    if (existing instanceof Promise) return existing;
    const derefed = existing?.deref();
    if (derefed) return Promise.resolve(derefed);

    const pending = this.loadRawSource(normalizedPath, base)
      .then((raw): SpriteAsset => {
        const asset: SpriteAsset = 'personal' in raw
          ? renderPersonalSprite(raw.image, raw.indexed, raw.personal, paletteRow, () => document.createElement('canvas'))
          : {
            image: raw.palette ? renderPaletteCanvas(raw.image, raw.palette, paletteRow) : raw.image,
            data: raw.data,
          };
        if (typeof WeakRef !== 'undefined') {
          this.renderedCache.set(cacheKey, new WeakRef(asset));
        } else {
          this.renderedCache.delete(cacheKey);
        }
        return asset;
      })
      .catch((error: unknown) => {
        this.renderedCache.delete(cacheKey);
        throw error;
      });

    this.renderedCache.set(cacheKey, pending);
    return pending;
  }

  /** 清除所有快取與逾時計時器。 */
  clear(): void {
    for (const entry of this.rawSources.values()) {
      if (entry.timer !== null) clearTimeout(entry.timer);
    }
    this.rawSources.clear();
    this.renderedCache.clear();
  }

  /** 共用同一路徑的載入工作，避免重複解碼。 */
  private loadRawSource(normalizedPath: string, base: string): Promise<RawSpriteSource> {
    const sourceKey = `${base}|${normalizedPath}`;
    let entry = this.rawSources.get(sourceKey);
    if (!entry) {
      const promise = this.fetchRawSource(normalizedPath, base).catch((error: unknown) => {
        this.rawSources.delete(sourceKey);
        throw error;
      });
      entry = { promise, timer: null };
      this.rawSources.set(sourceKey, entry);
    }

    if (entry.timer !== null) clearTimeout(entry.timer);
    const currentEntry = entry;
    currentEntry.timer = setTimeout(() => {
      if (this.rawSources.get(sourceKey) === currentEntry) {
        this.rawSources.delete(sourceKey);
      }
    }, this.sourceTtlMs);

    return currentEntry.promise;
  }

  /** 讀取精靈描述與影像，供各色盤共用。 */
  private async fetchRawSource(normalizedPath: string, base: string): Promise<RawSpriteSource> {
    const jsonUrl = resolveAssetUrl(normalizedPath, base);
    const response = await fetch(jsonUrl);
    if (!response.ok) {
      throw new Error(`無法載入精靈資料（HTTP ${response.status}）：${jsonUrl}`);
    }
    const payload: unknown = await response.json();
    const folder = normalizedPath.includes('/')
      ? normalizedPath.slice(0, normalizedPath.lastIndexOf('/') + 1)
      : '';
    if (normalizedPath.startsWith('personal-cosmetics/')) {
      const personal = payload as PersonalSpriteSource;
      const [image, indexed] = await Promise.all([
        decodeImage(resolveAssetUrl(`${folder}${personal.sheet}`, base)),
        personal.indexedSheet ? decodeImage(resolveAssetUrl(`${folder}${personal.indexedSheet}`, base)) : undefined,
      ]);
      return { personal, image, indexed };
    }
    const data = payload as SpriteData;
    const fileStem = normalizedPath.slice(normalizedPath.lastIndexOf('/') + 1).replace(/\.json$/, '');
    const imageUrl = resolveAssetUrl(`${folder}${data.image ?? `${fileStem}.png`}`, base);
    const paletteUrl = data.palette ? resolveAssetUrl(`${folder}${data.palette}`, base) : null;

    const [image, palette] = await Promise.all([
      decodeImage(imageUrl),
      paletteUrl ? decodeImage(paletteUrl) : Promise.resolve(undefined),
    ]);

    return { data, image, palette };
  }
}

export const sharedSpriteLoader = new SpriteAssetLoader();

/** 使用共用快取載入精靈或紙娃娃部件。 */
export function loadSpriteAsset(
  jsonRelativePath: string,
  paletteRow = 0,
  base: string = DEFAULT_ASSET_BASE,
): Promise<SpriteAsset> {
  return sharedSpriteLoader.load(jsonRelativePath, paletteRow, base);
}
