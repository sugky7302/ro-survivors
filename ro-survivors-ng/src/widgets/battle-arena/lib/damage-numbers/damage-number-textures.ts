import { CanvasTexture, NearestFilter, SRGBColorSpace } from 'three';
import { DAMAGE_NUMBER_POOL_LIMIT } from './damage-number-sprite-pool';

/** 紋理內實際有文字或星爆的尺寸，單位為來源像素。 */
export interface DamageNumberInk {
  readonly width: number;
  readonly height: number;
}

/** 一個浮字持有的紋理。浮字離場時用 key 歸還。 */
interface DamageNumberTexture {
  readonly key: string;
  readonly texture: CanvasTexture;
  readonly ink?: DamageNumberInk;
}

/** 像素紋理的尺寸與繪製方式。變體區分階級和可用的素材。 */
interface NumberTextureArt {
  readonly variant: string;
  readonly width: number;
  readonly height: number;
  readonly paint: (context: CanvasRenderingContext2D) => DamageNumberInk | void;
}

/** 多段浮字獨占的畫布，可在更新累計值時重繪同一張紋理。 */
export interface DamageNumberSurface {
  readonly context: CanvasRenderingContext2D;
  readonly texture: CanvasTexture;
}

/** 以像素取樣建立浮字紋理，同時沿用場景的正確色域。 */
function createNumberTexture(canvas: HTMLCanvasElement): CanvasTexture {
  const texture = new CanvasTexture(canvas);
  texture.generateMipmaps = false;
  texture.minFilter = NearestFilter;
  texture.magFilter = NearestFilter;
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** 讓同時顯示的同數值、同顏色浮字共用紋理。最後一個浮字離場時釋放紋理。 */
export class DamageNumberTextures {
  private readonly active = new Map<string, DamageNumberTexture & { users: number }>();
  private readonly freeSurfaces: DamageNumberSurface[] = [];

  /** 依顯示文字和顏色共用紋理。若無法取得 2D 繪圖環境，回傳 null。 */
  acquire(text: string, color: string, art: NumberTextureArt): DamageNumberTexture | null {
    const key = `${art.variant}:${text}:${color}`;
    const existing = this.active.get(key);
    if (existing) {
      existing.users++;
      return existing;
    }

    const canvas = document.createElement('canvas');
    canvas.width = art.width;
    canvas.height = art.height;
    const context = canvas.getContext('2d');
    if (!context) return null;
    const ink = art.paint(context);
    const texture = createNumberTexture(canvas);
    const entry = { key, texture, ...(ink && { ink }), users: 1 };
    this.active.set(key, entry);
    return entry;
  }

  /** 取用固定規格的累計畫布。呼叫端重繪前清除上一個累計值。 */
  acquireSurface(width: number, height: number): DamageNumberSurface | null {
    const reused = this.freeSurfaces.pop();
    if (reused) return reused;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    return context ? { context, texture: createNumberTexture(canvas) } : null;
  }

  /** 歸還多段浮字畫布，供下一次施放重用。 */
  releaseSurface(surface: DamageNumberSurface): void {
    if (this.freeSurfaces.length < DAMAGE_NUMBER_POOL_LIMIT) this.freeSurfaces.push(surface);
    else surface.texture.dispose();
  }

  /** 歸還一個浮字的紋理。其他仍顯示的浮字可以繼續使用。 */
  release(key: string): void {
    const entry = this.active.get(key);
    if (!entry || --entry.users > 0) return;
    this.active.delete(key);
    entry.texture.dispose();
  }

  /** 場景離開時釋放仍有浮字使用的紋理。 */
  dispose(): void {
    for (const { texture } of this.active.values()) texture.dispose();
    this.active.clear();
    for (const { texture } of this.freeSurfaces) texture.dispose();
    this.freeSurfaces.length = 0;
  }
}
