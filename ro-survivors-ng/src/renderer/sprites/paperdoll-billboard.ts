import { LinearFilter, type Camera, type Mesh, type Texture, type WebGLRenderer } from 'three';
import type { SpriteAsset } from '../resources/sprite.types';
import { PlayerPaperdollAtlases, type PlayerPaperdollParts } from './player-paperdoll-atlases';
import { createSpriteAtlasTexture, placeUprightBillboard, spriteFrameRect,
  type SpriteBillboard, type SpriteFrameRect } from './sprite-billboard';

/** 將紙娃娃圖集影格轉成世界空間使用的矩形。部件偏移採原作合成後的像素單位。 */
export function paperdollFrameRect(data: readonly number[], dx: number, dy: number): SpriteFrameRect {
  const frame = spriteFrameRect(data);
  const atlasScale = data[6] ?? 1;
  return {
    ...frame,
    atlasScale,
    originX: frame.originX - dx / atlasScale,
    originY: frame.originY - dy / atlasScale,
  };
}

/** 角色紙娃娃直立於世界，並沿視線排序圖層。參考 soul_linker 的 sG、setView 與 emit。 */
export function placePaperdollBillboard(
  mesh: Mesh,
  camera: Camera,
  x: number,
  ground: number,
  z: number,
  layer: number,
): void {
  placeUprightBillboard(mesh, camera, x, ground, z, layer);
}

/** 使用 2× 的取樣座標，並使腳底、部位偏移和世界尺寸維持原值。 */
export function enhancedPaperdollFrame(frame: SpriteFrameRect): SpriteFrameRect {
  return { ...frame, x: frame.x * 2, y: frame.y * 2, w: frame.w * 2, h: frame.h * 2,
    originX: frame.originX * 2, originY: frame.originY * 2, atlasScale: (frame.atlasScale ?? 1) / 2, uvInset: 0.5 };
}

/** 供同場景的本體、分身與隨身部件共用 GPU 貼圖。須先卸下借用者再釋放。 */
export class PlayerPaperdollTextures {
  private readonly atlases: PlayerPaperdollAtlases;
  private readonly textures = new Map<HTMLCanvasElement, Texture>();
  private warmup?: number;
  private enhanced = false;

  /** 使用場景 WebGL 允許的最大貼圖尺寸。 */
  constructor(private readonly renderer?: Pick<WebGLRenderer, 'capabilities' | 'initTexture'>) {
    this.atlases = new PlayerPaperdollAtlases(renderer?.capabilities?.maxTextureSize);
  }

  /** 原圖可立即繪製。等部件批次完成後，由下一幀採用強化圖集。 */
  setAppearance(parts: PlayerPaperdollParts, onReady?: () => void): void {
    this.release();
    this.atlases.setAppearance(parts, () => {
      const images = this.atlases.images();
      /** 每幀只上傳一張圖集，以免整組在首次繪圖時同時占用主執行緒。 */
      const uploadNext = (): void => {
        this.warmup = undefined;
        const image = images.shift();
        if (!image) {
          this.enhanced = this.textures.size > 0;
          if (this.enhanced) onReady?.();
          return;
        }
        const texture = createSpriteAtlasTexture(image);
        texture.minFilter = texture.magFilter = LinearFilter;
        try {
          this.renderer?.initTexture?.(texture);
          this.textures.set(image, texture);
        } catch {
          texture.dispose();
        }
        this.warmup = requestAnimationFrame(uploadNext);
      };
      this.warmup = requestAnimationFrame(uploadNext);
    });
  }

  /** 換圖時保留影格幾何。線性取樣只影響此角色的強化圖集。 */
  draw(billboard: SpriteBillboard, asset: SpriteAsset, frame: SpriteFrameRect): void {
    const image = this.enhanced ? this.atlases.imageFor(asset) : undefined;
    const texture = image && this.textures.get(image);
    if (!texture) {
      billboard.setTexture(asset.image);
      billboard.setFrame(frame);
      return;
    }
    billboard.setTexture(image!, texture);
    billboard.setFrame(enhancedPaperdollFrame(frame));
  }

  /** 釋放此場景的 GPU 貼圖及圖集租約。 */
  release(): void {
    if (this.warmup !== undefined) cancelAnimationFrame(this.warmup);
    this.warmup = undefined;
    this.enhanced = false;
    for (const texture of this.textures.values()) texture.dispose();
    this.textures.clear();
    this.atlases.release();
  }
}
