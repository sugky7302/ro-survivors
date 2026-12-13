import * as THREE from 'three';

/** 浮字精靈池預設保留數量，與最高畫質的同時顯示上限一致。 */
export const DAMAGE_NUMBER_POOL_LIMIT = 120;

/** 建立浮字用的精靈材質：透明、不寫深度、不受地形或貼圖遮擋。 */
function createMaterial(): THREE.SpriteMaterial {
  return new THREE.SpriteMaterial({
    transparent: true, depthWrite: false, depthTest: false, toneMapped: false,
  });
}

/**
 * 傷害浮字的精靈池。
 * 大量命中時每一擊都會配置一個 `THREE.Sprite` 與 `SpriteMaterial`，淡出後立刻釋放，
 * 造成明顯的物件配置與回收尖峰。改為在淡出後把精靈放回池中重用，只歸還共用的紋理。
 * 同時顯示上限（{@link DAMAGE_NUMBER_POOL_LIMIT}）就是池的上限，因此池不會無限成長。
 */
export class DamageNumberSpritePool {
  private readonly free: THREE.Sprite[] = [];
  private readonly active = new Set<THREE.Sprite>();
  private disposed = false;

  /**
   * 取出一個可用的精靈，並套用本次顯示所需的紋理與層級。
   * 場景卸載後再取用會拋出錯誤。
   * 重用時不需 `material.needsUpdate`：`three` 每幀重新組出材質參數，貼圖變更會直接反映。
   */
  acquire(map: THREE.Texture, renderOrder: number): THREE.Sprite {
    if (this.disposed) throw new Error('浮字精靈池已釋放。');
    const sprite = this.free.pop() ?? new THREE.Sprite(createMaterial());
    const material = sprite.material as THREE.SpriteMaterial;
    this.active.add(sprite);
    sprite.position.set(0, 0, 0);
    sprite.scale.set(1, 1, 1);
    sprite.quaternion.identity();
    sprite.center.set(0.5, 0.5);
    material.color.setHex(0xffffff);
    material.rotation = 0;
    material.map = map;
    material.opacity = 1;
    sprite.renderOrder = renderOrder;
    sprite.visible = true;
    return sprite;
  }

  /** 把淡出的精靈放回池中；超出上限時才真正釋放材質。 */
  release(sprite: THREE.Sprite): void {
    if (!this.active.delete(sprite)) return;
    sprite.removeFromParent();
    sprite.visible = false;
    const material = sprite.material as THREE.SpriteMaterial;
    // 放開已歸還的共用紋理參照，避免池長期保留不再使用的畫布。
    material.map = null;
    if (this.disposed || this.free.length >= DAMAGE_NUMBER_POOL_LIMIT) {
      material.dispose();
      return;
    }
    this.free.push(sprite);
  }

  /** 目前池中可重用的數量。 */
  get available(): number {
    return this.free.length;
  }

  /** 卸載所有借出和閒置的精靈。共用紋理由紋理快取釋放。 */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const sprite of this.active) this.release(sprite);
    for (const sprite of this.free) (sprite.material as THREE.SpriteMaterial).dispose();
    this.free.length = 0;
  }
}
