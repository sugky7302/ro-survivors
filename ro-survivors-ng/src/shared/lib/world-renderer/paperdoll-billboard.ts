import * as THREE from 'three';
import { spriteFrameRect, type SpriteFrameRect } from './sprite-billboard';

const back = new THREE.Vector3();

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
  camera.getWorldDirection(back).negate();
  const horizontal = Math.hypot(back.x, back.z);
  const bias = 28 + layer * 0.6;

  mesh.rotation.set(0, Math.atan2(back.x, back.z), 0);
  mesh.scale.y = 1 / Math.max(0.5, horizontal);
  mesh.position.set(x + back.x * bias, ground + back.y * bias, z + back.z * bias);
}
