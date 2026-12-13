import { describe, expect, it, vi } from 'vitest';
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
    sprite.position.set(1, 2, 3);
    sprite.scale.setScalar(3);
    sprite.center.set(0, 1);
    sprite.rotation.z = 1;
    material.rotation = 0.7;
    material.color.setHex(0xff0000);
    material.opacity = 0.25;
    sprite.visible = false;
    pool.release(sprite);

    const next = fakeTexture();
    const reused = pool.acquire(next, 21);
    expect((reused.material as THREE.SpriteMaterial).map).toBe(next);
    expect((reused.material as THREE.SpriteMaterial).opacity).toBe(1);
    expect(reused.renderOrder).toBe(21);
    expect(reused.visible).toBe(true);
    expect(reused.position.toArray()).toEqual([0, 0, 0]);
    expect(reused.scale.toArray()).toEqual([1, 1, 1]);
    expect(reused.quaternion.toArray()).toEqual([0, 0, 0, 1]);
    expect(reused.center.toArray()).toEqual([0.5, 0.5]);
    expect(reused.material.rotation).toBe(0);
    expect(reused.material.color.getHex()).toBe(0xffffff);
    expect(reused.material.depthWrite).toBe(false);
    expect(reused.material.depthTest).toBe(false);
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
    const released = vi.fn();
    for (const sprite of sprites) sprite.material.addEventListener('dispose', released);
    for (const sprite of sprites) pool.release(sprite);
    expect(released).toHaveBeenCalledTimes(5);
    pool.release(sprites.at(-1)!);
    expect(released).toHaveBeenCalledTimes(5);
    expect(pool.available).toBe(DAMAGE_NUMBER_POOL_LIMIT);
  });

  it('重複歸還不會借出兩次，卸載時只釋放自己的材質', () => {
    const pool = new DamageNumberSpritePool();
    const scene = new THREE.Scene();
    const shared = fakeTexture();
    const textureDisposed = vi.spyOn(shared, 'dispose');
    const sprite = pool.acquire(shared, 20);
    pool.release(sprite);
    pool.release(sprite);
    const first = pool.acquire(shared, 20);
    const second = pool.acquire(shared, 21);
    expect(second).not.toBe(first);
    const released = vi.spyOn(second.material, 'dispose');
    scene.add(first, second);
    pool.release(first);
    expect(second.material.map).toBe(shared);
    pool.dispose();
    pool.dispose();
    pool.release(second);
    expect(scene.children).toHaveLength(0);
    expect(released).toHaveBeenCalledTimes(1);
    expect(textureDisposed).not.toHaveBeenCalled();
    expect(() => pool.acquire(shared, 22)).toThrow('浮字精靈池已釋放');
  });

  it('釋放整池後不再接受重用', () => {
    const pool = new DamageNumberSpritePool();
    const sprite = pool.acquire(fakeTexture(), 20);
    pool.release(sprite);
    pool.dispose();
    expect(pool.available).toBe(0);

    // 忽略卸載後才收到的歸還通知。
    pool.release(sprite);
    expect(pool.available).toBe(0);
  });
});
