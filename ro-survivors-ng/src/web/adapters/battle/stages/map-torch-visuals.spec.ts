import * as THREE from '@renderer/testing';
import { afterEach, expect, it, vi } from 'vitest';
import type { AssetManifest } from '@web/adapters/assets';
import { MapTorchVisuals } from '../lib/battle-visuals';

afterEach(() => vi.restoreAllMocks());

it('依原作地圖座標播放雙層火炬，遠離後回收並共用貼圖', () => {
  const textures: THREE.Texture[] = [];
  const disposals = Array.from({ length: 13 }, () => vi.fn());
  const load = vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(() => {
    const texture = new THREE.Texture({ width: 256, height: 256 } as HTMLImageElement);
    texture.addEventListener('dispose', disposals[textures.length]!);
    textures.push(texture);
    return texture;
  });
  const manifest = {
    fxTextures: Object.fromEntries(Array.from({ length: 13 }, (_, index) =>
      [`tex_torch${index + 1}`, `fxtex/tex_torch${index + 1}.png`])),
  } as AssetManifest;
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 144, 1000);
  camera.lookAt(0, 144, 0);
  camera.updateMatrixWorld();
  const group = new THREE.Group();
  const fires = [{ x: 16, y: 35, h: 16 }, { x: 1700, y: 0, h: 0 }];
  const player = { x: 0, y: 0 };
  const torches = new MapTorchVisuals(group, manifest, () => 128);

  try {
    torches.render(fires, player, camera, 0, 1);
    expect(load).toHaveBeenCalledTimes(13);
    expect(group.children).toHaveLength(2);
    const [primary, secondary] = group.children as THREE.Sprite[];
    expect(primary!.position.toArray()).toEqual([16, 144, 35]);
    expect(primary!.center.y).toBeCloseTo(0.16);
    expect(primary!.scale.toArray()).toEqual([128, 128, 1]);
    expect(primary!.material.blending).toBe(THREE.AdditiveBlending);
    expect(primary!.material.depthTest).toBe(false);
    expect(primary!.material.map).toBe(textures[0]);
    expect(secondary!.material.map).toBe(textures[6]);
    expect(secondary!.material.opacity).toBe(0.7);

    torches.render(fires, player, camera, 65, 0.5);
    expect(primary!.material.map).toBe(textures[1]);
    expect(secondary!.material.map).toBe(textures[7]);
    expect(secondary!.material.opacity).toBe(0.35);
    torches.render(fires, { x: -2000, y: 0 }, camera, 16, 1);
    expect(group.children).toHaveLength(0);
    torches.render(fires, player, camera, 0, 1);
    expect(group.children).toHaveLength(2);
    expect(load).toHaveBeenCalledTimes(13);
  } finally {
    torches.dispose();
  }
  expect(group.children).toHaveLength(0);
  for (const dispose of disposals) expect(dispose).toHaveBeenCalledOnce();
});
