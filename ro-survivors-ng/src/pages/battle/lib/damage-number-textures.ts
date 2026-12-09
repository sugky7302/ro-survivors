import { CanvasTexture } from 'three';

/** 一個浮字持有的紋理。浮字離場時用 key 歸還。 */
interface DamageNumberTexture {
  readonly key: string;
  readonly texture: CanvasTexture;
}

/** 讓同時顯示的同數值、同顏色浮字共用紋理。最後一個浮字離場時釋放紋理。 */
export class DamageNumberTextures {
  private readonly active = new Map<string, DamageNumberTexture & { users: number }>();

  /** 取得數值四捨五入後的紋理。若無法取得 2D 繪圖環境，回傳 null。 */
  acquire(amount: number, color: string): DamageNumberTexture | null {
    const text = String(Math.round(amount));
    const key = `${text}:${color}`;
    const existing = this.active.get(key);
    if (existing) {
      existing.users++;
      return existing;
    }

    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 64;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.font = '900 28px Nunito, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.lineWidth = 4;
    context.strokeStyle = '#1a1a1a';
    context.strokeText(text, 64, 32);
    context.fillStyle = color;
    context.fillText(text, 64, 32);
    const entry = { key, texture: new CanvasTexture(canvas), users: 1 };
    this.active.set(key, entry);
    return entry;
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
