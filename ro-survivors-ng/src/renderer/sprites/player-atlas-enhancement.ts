import type { SpriteAsset } from '../resources/sprite.types';

/** 持有二倍圖集直到釋放。未完成、已釋放或裝置不支援時，呼叫端須用原圖。 */
export interface PlayerAtlasLease {
  readonly ready: Promise<HTMLCanvasElement | undefined>;
  readonly image: HTMLCanvasElement | undefined;
  /** 停止使用圖集。最後一位使用者釋放時取消工作並清空畫布，可重複呼叫。 */
  release(): void;
}

/** 同一份換色圖與裁切資料共用產生工作，最後一位使用者負責回收。 */
interface AtlasJob {
  users: number;
  reserved: boolean;
  image?: HTMLCanvasElement;
  ready: Promise<HTMLCanvasElement | undefined>;
}

const jobs = new WeakMap<SpriteAsset, AtlasJob>();
// 預留製作中和已完成的二倍 RGBA 畫布。原圖及顯示卡貼圖另計。
let reservedPixels = 0;
let activePixels = 0;
let queue = Promise.resolve();

/** 回傳共用二倍 RGBA 畫布的估計位元組數。預留量包含已完成及排隊中的圖集。 */
export function playerAtlasUsage(): { activeBytes: number; reservedBytes: number } {
  return { activeBytes: activePixels * 4, reservedBytes: reservedPixels * 4 };
}

const fallback: PlayerAtlasLease = {
  ready: Promise.resolve(undefined),
  image: undefined,
  /** 回退時沒有需要歸還的資源。 */
  release() {},
};

/** 以原始影格為邊界執行 Scale2x。透明邊界使鄰格顏色不會滲入輪廓。 */
function expandTile(tile: ImageData, expanded: ImageData): void {
  const { width, height } = tile;
  const source = new Uint32Array(tile.data.buffer);
  const pixels = new Uint32Array(expanded.data.buffer);
  const stride = width * 2;
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      const index = row * width + col;
      const center = source[index];
      const top = row ? source[index - width] : 0;
      const bottom = row + 1 < height ? source[index + width] : 0;
      const left = col ? source[index - 1] : 0;
      const right = col + 1 < width ? source[index + 1] : 0;
      const edge = top !== bottom && left !== right;
      const point = row * 2 * stride + col * 2;
      pixels[point] = edge && top === left ? left : center;
      pixels[point + 1] = edge && top === right ? right : center;
      pixels[point + stride] = edge && bottom === left ? left : center;
      pixels[point + stride + 1] = edge && bottom === right ? right : center;
    }
  }
}

/** 放大頭像或色票所需的小影格。大影格由分批圖集處理，低記憶體裝置沿用原圖。 */
export function enhancePlayerThumbnail(asset: SpriteAsset, frame: readonly number[]): HTMLCanvasElement | undefined {
  const [left, top, width, height] = frame;
  const memory = (globalThis.navigator as Navigator & { deviceMemory?: number } | undefined)?.deviceMemory;
  if (typeof document === 'undefined' || (memory !== undefined && memory <= 2) ||
      width <= 0 || height <= 0 || width * height > 12_288) return undefined;
  const source = document.createElement('canvas');
  const output = document.createElement('canvas');
  try {
    source.width = width;
    source.height = height;
    output.width = width * 2;
    output.height = height * 2;
    const src = source.getContext('2d', { willReadFrequently: true });
    const dst = output.getContext('2d');
    if (!src || !dst) return undefined;
    src.drawImage(asset.image, left, top, width, height, 0, 0, width, height);
    const expanded = dst.createImageData(output.width, output.height);
    expandTile(src.getImageData(0, 0, width, height), expanded);
    dst.putImageData(expanded, 0, 0);
    return output;
  } catch {
    return undefined;
  } finally {
    source.width = 0;
  }
}

/** 分批製作整張圖集。取消或讀取失敗時丟棄部分結果，避免顯示空白影格。 */
async function buildAtlas(asset: SpriteAsset, job: AtlasJob): Promise<HTMLCanvasElement | undefined> {
  if (!job.users) return undefined;
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  if (!job.users) return undefined;
  const source = document.createElement('canvas');
  const output = document.createElement('canvas');
  try {
    source.width = asset.image.width;
    source.height = asset.image.height;
    output.width = source.width * 2;
    output.height = source.height * 2;
    const src = source.getContext('2d', { willReadFrequently: true });
    const dst = output.getContext('2d');
    if (!src || !dst) return undefined;
    src.drawImage(asset.image, 0, 0);
    let start = performance.now();
    for (const [x, y, width, height] of asset.data.frames) {
      if (width <= 0 || height <= 0) continue;
      if (x < 0 || y < 0 || x + width > source.width || y + height > source.height) return undefined;
      if (performance.now() - start >= 4) {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        if (!job.users) return undefined;
        start = performance.now();
      }
      const tile = src.getImageData(x, y, width, height);
      const expanded = dst.createImageData(width * 2, height * 2);
      expandTile(tile, expanded);
      dst.putImageData(expanded, x * 2, y * 2);
    }
    activePixels += output.width * output.height;
    job.image = output;
    return output;
  } finally {
    source.width = 0;
    if (!job.image) output.width = 0;
  }
}

/** 取得共用圖集。原圖的裁切座標須乘二，錨點、世界尺寸與動作資料維持原值。 */
export function acquirePlayerAtlas(asset: SpriteAsset, maxTextureSize = 8192): PlayerAtlasLease {
  const { width, height } = asset.image;
  const limit = Math.min(8192, maxTextureSize);
  const memory = (globalThis.navigator as Navigator & { deviceMemory?: number } | undefined)?.deviceMemory;
  if (typeof document === 'undefined' || (memory !== undefined && memory <= 2) ||
      !width || !height || width * 2 > limit || height * 2 > limit || !asset.data.frames.length) return fallback;
  const pixels = width * height * 4;
  let job = jobs.get(asset);
  if (!job) {
    const budgetMiB = memory === undefined ? 32 : memory <= 4 ? 24 : 64;
    if (reservedPixels + pixels > budgetMiB * 1024 * 1024 / 4) return fallback;
    reservedPixels += pixels;
    const next: AtlasJob = { users: 0, reserved: true, ready: Promise.resolve(undefined) };
    // 一次只製作一層，避免換裝時所有圖層同時占用主執行緒與暫存畫布。
    next.ready = queue.then(() => buildAtlas(asset, next)).catch(() => undefined);
    queue = next.ready.then((image) => {
      if (!image && next.reserved) {
        next.reserved = false;
        reservedPixels -= pixels;
      }
    });
    jobs.set(asset, next);
    job = next;
  }
  job.users++;
  let released = false;
  return {
    ready: job.ready.then((image) => released ? undefined : image),
    /** 只提供仍由本使用者持有的完整圖集。 */
    get image() { return released ? undefined : job.image; },
    /** 歸還本次借用，最後一次歸還時立即回收圖集預算。 */
    release() {
      if (released) return;
      released = true;
      if (--job.users) return;
      jobs.delete(asset);
      if (job.reserved) {
        job.reserved = false;
        reservedPixels -= pixels;
      }
      if (job.image) {
        activePixels -= pixels;
        job.image.width = 0;
      }
      job.image = undefined;
    },
  };
}
