import { CanvasTexture, NearestFilter, SRGBColorSpace } from 'three';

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

/** 暴擊像素紋理的變體。階級相同時共用同一張已合成的星爆與數字。 */
interface CriticalTextureArt {
  readonly variant: number;
  readonly width: number;
  readonly height: number;
  readonly paint: (context: CanvasRenderingContext2D, amount: string) => DamageNumberInk | void;
}

/** 讓同時顯示的同數值、同顏色浮字共用紋理。最後一個浮字離場時釋放紋理。 */
export class DamageNumberTextures {
  private readonly active = new Map<string, DamageNumberTexture & { users: number }>();

  /** 取得數值四捨五入後的紋理。若無法取得 2D 繪圖環境，回傳 null。 */
  acquire(amount: number, color: string, art?: CriticalTextureArt): DamageNumberTexture | null {
    const text = String(Math.round(amount));
    const key = art ? `crit:${art.variant}:${text}:${color}` : `${text}:${color}`;
    const existing = this.active.get(key);
    if (existing) {
      existing.users++;
      return existing;
    }

    const canvas = document.createElement('canvas');
    canvas.width = art?.width ?? 128;
    canvas.height = art?.height ?? 64;
    const context = canvas.getContext('2d');
    if (!context) return null;
    const ink = art?.paint(context, text);
    if (!art) this.paintRegular(context, text, color);
    const texture = new CanvasTexture(canvas);
    if (art) {
      texture.generateMipmaps = false;
      texture.minFilter = NearestFilter;
      texture.magFilter = NearestFilter;
      texture.colorSpace = SRGBColorSpace;
    }
    const entry = { key, texture, ...(ink && { ink }), users: 1 };
    this.active.set(key, entry);
    return entry;
  }

  /** 繪製一般傷害與治療浮字。 */
  private paintRegular(context: CanvasRenderingContext2D, text: string, color: string): void {
    context.font = '900 28px Nunito, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.lineWidth = 4;
    context.strokeStyle = '#1a1a1a';
    context.strokeText(text, 64, 32);
    context.fillStyle = color;
    context.fillText(text, 64, 32);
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
  }
}
