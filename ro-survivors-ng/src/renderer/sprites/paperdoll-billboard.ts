import type * as THREE from 'three';
import { placeUprightBillboard, spriteFrameRect, type SpriteFrameRect } from './sprite-billboard';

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
  mesh: THREE.Mesh,
  camera: THREE.Camera,
  x: number,
  ground: number,
  z: number,
  layer: number,
): void {
  placeUprightBillboard(mesh, camera, x, ground, z, layer);
}
