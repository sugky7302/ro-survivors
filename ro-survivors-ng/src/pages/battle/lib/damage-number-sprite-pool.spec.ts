import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { DAMAGE_NUMBER_POOL_LIMIT, DamageNumberSpritePool } from './damage-number-sprite-pool';

/** 建立可供測試的假紋理，不需要 WebGL 或畫布。 */
function fakeTexture(): THREE.Texture {
  return new THREE.Texture();
}

describe('傷害浮字精靈池', () => {
  it('首次取用時才建立精靈，放回後可重複使用同一個物件', () => {
    const pool = new DamageNumberSpritePool();
    expect(pool.available).toBe(0);
    const first = pool.acquire(fakeTexture(), 20);
    expect(first.material).toBeInstanceOf(THREE.SpriteMaterial);
    expect(pool.available).toBe(0);

    pool.release(first);
    expect(pool.available).toBe(1);
    const second = pool.acquire(fakeTexture(), 21);
    expect(second).toBe(first);
    expect(pool.available).toBe(0);
  });

  it('重用時重設貼圖、透明度與層級', () => {
    const pool = new DamageNumberSpritePool();
    const sprite = pool.acquire(fakeTexture(), 20);
    const material = sprite.material as THREE.SpriteMaterial;
    material.opacity = 0.25;
    sprite.visible = false;
    pool.release(sprite);

    const next = fakeTexture();
    const reused = pool.acquire(next, 21);
    expect((reused.material as THREE.SpriteMaterial).map).toBe(next);
    expect((reused.material as THREE.SpriteMaterial).opacity).toBe(1);
    expect(reused.renderOrder).toBe(21);
    expect(reused.visible).toBe(true);
  });

  it('放回時脫離場景並放開共用紋理參照', () => {
    const scene = new THREE.Scene();
    const pool = new DamageNumberSpritePool();
    const sprite = pool.acquire(fakeTexture(), 20);
    scene.add(sprite);
    expect(sprite.parent).toBe(scene);

    pool.release(sprite);
    expect(sprite.parent).toBeNull();
    expect((sprite.material as THREE.SpriteMaterial).map).toBeNull();
    expect(sprite.visible).toBe(false);
  });

  it('池不會超過上限，超出的精靈直接釋放材質', () => {
    const pool = new DamageNumberSpritePool();
    const sprites = Array.from({ length: DAMAGE_NUMBER_POOL_LIMIT + 5 }, () => pool.acquire(fakeTexture(), 20));
    for (const sprite of sprites) pool.release(sprite);
    expect(pool.available).toBe(DAMAGE_NUMBER_POOL_LIMIT);
  });

  it('釋放整池後不再接受重用', () => {
    const pool = new DamageNumberSpritePool();
    const sprite = pool.acquire(fakeTexture(), 20);
    pool.release(sprite);
    pool.dispose();
    expect(pool.available).toBe(0);

    // 已釋放的池再放回精靈時直接釋放材質，不會留在池中。
    pool.release(sprite);
    expect(pool.available).toBe(0);
  });
});
