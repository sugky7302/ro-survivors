import type * as THREE from 'three';

export const LENS_SECTORS = [17, 67, 117, 167, 217, 272, 317, 350] as const;

/** 每個場景保留一組離場光芒，避免連續命中反覆釋放材質及連結著色器。 */
export class HitLensPool {
  private spare?: THREE.Sprite[];
  private closed = false;

  /** 建立函式應把新精靈掛入場景。銷毀函式只釋放精靈材質，貼圖由場景管理。 */
  constructor(
    private readonly group: THREE.Group,
    private readonly create: () => THREE.Sprite,
    private readonly destroy: (sprites: readonly THREE.Sprite[]) => void,
  ) {}

  /** 借出一組獨立光芒，由本次命中特效在結束時歸還一次。 */
  acquire(): THREE.Sprite[] {
    const sprites = this.spare;
    if (!sprites) return LENS_SECTORS.map(this.create);
    this.spare = undefined;
    this.group.add(...sprites);
    return sprites;
  }

  /** 重疊命中結束時僅保留首組，其餘立即釋放。 */
  release(sprites: THREE.Sprite[]): void {
    if (this.closed || this.spare) {
      this.destroy(sprites);
      return;
    }
    for (const sprite of sprites) {
      sprite.visible = false;
      sprite.removeFromParent();
    }
    this.spare = sprites;
  }

  /** 關閉回收並清空閒置材質。仍在播放的光芒於歸還時釋放。 */
  dispose(): void {
    this.closed = true;
    if (this.spare) this.destroy(this.spare);
    this.spare = undefined;
  }
}
