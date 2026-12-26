import type { PaperdollEquipmentAssets } from '../resources/paperdoll.types';
import type { SpriteAsset } from '../resources/sprite.types';
import { acquirePlayerAtlas, type PlayerAtlasLease } from './player-atlas-enhancement';

/** 可由畫布或場景借用的角色部件。寵物不屬於角色圖集。 */
export interface PlayerPaperdollParts {
  readonly body: SpriteAsset;
  readonly head?: SpriteAsset;
  readonly equipment?: PaperdollEquipmentAssets;
  readonly falcon?: SpriteAsset;
}

/** 同一外觀的部件完成後才一次切換畫質。呼叫端換裝或離場時須釋放。 */
export class PlayerPaperdollAtlases {
  private appearance?: PlayerPaperdollParts;
  private leases = new Map<SpriteAsset, PlayerAtlasLease>();
  private enhanced = false;

  /** 使用場景的貼圖尺寸上限。2D 預覽可省略此上限。 */
  constructor(private readonly maxTextureSize?: number) {}

  /** 借用目前外觀。取消的批次即使稍後完成，也不能更新新外觀。 */
  setAppearance(appearance: PlayerPaperdollParts | null, onReady?: () => void): void {
    if (this.appearance === (appearance ?? undefined)) return;
    this.release();
    if (!appearance) return;
    this.appearance = appearance;
    const { body, head, equipment, falcon } = appearance;
    const parts = [body, head, ...(equipment?.headgear ?? []), equipment?.robe, equipment?.weapon,
      equipment?.shield, equipment?.cart, falcon];
    const leases = this.leases;
    for (const part of parts) {
      if (part && !leases.has(part)) leases.set(part, acquirePlayerAtlas(part, this.maxTextureSize));
    }
    void Promise.all([...leases.values()].map(lease => lease.ready)).then(images => {
      if (this.leases !== leases || !images.some(Boolean)) return;
      this.enhanced = true;
      onReady?.();
    });
  }

  /** 回傳目前可用的同尺寸倍率圖集。個別部件超過限制時沿用原版。 */
  imageFor(asset: SpriteAsset): HTMLCanvasElement | undefined {
    return this.enhanced ? this.leases.get(asset)?.image : undefined;
  }

  /** 列出已完成的圖集，讓場景能分幀預先上傳 GPU 貼圖。 */
  images(): HTMLCanvasElement[] {
    return [...this.leases.keys()].map(asset => this.imageFor(asset))
      .filter((image): image is HTMLCanvasElement => Boolean(image));
  }

  /** 放棄目前外觀，讓沒有其他使用者的圖集立即回收。 */
  release(): void {
    for (const lease of this.leases.values()) lease.release();
    this.leases = new Map();
    this.appearance = undefined;
    this.enhanced = false;
  }
}
