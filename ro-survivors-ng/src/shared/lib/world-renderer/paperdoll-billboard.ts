import * as THREE from 'three';

const back = new THREE.Vector3();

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
