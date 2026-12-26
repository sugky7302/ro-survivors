import { afterEach, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { PaperdollWeaponTip } from './paperdoll-weapon-tip';
import type { SpriteAsset } from '../resources/sprite.types';
import { SpriteBillboard, spriteFrameRect } from './sprite-billboard';

afterEach(() => vi.restoreAllMocks());

it('使用露出地面的武器像素作為槍尖掛點', () => {
  const image = document.createElement('canvas');
  const pixels = new Uint8ClampedArray(8 * 8 * 4);
  pixels[(7 * 8 + 1) * 4 + 3] = 255;
  pixels[(1 * 8 + 4) * 4 + 3] = 255;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    canvas: document.createElement('canvas'), drawImage: vi.fn(), getImageData: () => ({ data: pixels }),
  } as unknown as CanvasRenderingContext2D);
  const frame = [0, 0, 8, 8, 4, 6];
  const asset = { image, data: { frames: [frame], actions: {} } } as SpriteAsset;
  const billboard = new SpriteBillboard(image, 1);
  billboard.setFrame(spriteFrameRect(frame));
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 24, 32);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const tip = new PaperdollWeaponTip();
  tip.setFrame(asset, frame, billboard.object3d);
  const anchor = new THREE.Vector3();
  expect(tip.read(camera, 0, 1, () => undefined, anchor)).toBe(true);
  expect(anchor.toArray()).toEqual([-2.5, -1.5, 0]);
  expect(tip.read(camera, 0, 1, () => 0, anchor)).toBe(true);
  expect(anchor.toArray()).toEqual([0.5, 4.5, 0]);
  billboard.dispose();
});
