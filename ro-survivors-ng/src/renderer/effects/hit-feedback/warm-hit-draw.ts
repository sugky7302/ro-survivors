import * as THREE from 'three';

/**
 * 部分後端到第一次繪製才建立管線。載入期間提交一次火花、光芒和穿刺。
 * 重用正式緩衝區，不加入戰鬥場景。呼叫後還原所有借用狀態。
 */
export function warmHitDraw(
  renderer: THREE.WebGLRenderer, world: THREE.Scene, batch: THREE.Points, ray: THREE.Sprite,
  thrust: THREE.Mesh,
): void {
  const scene = new THREE.Scene();
  // Three.js 依燈光數量分開快取管線，預備場景須與正式場景一致。
  for (const child of world.children) {
    if (child instanceof THREE.Light) scene.add(child.clone());
  }
  const camera = new THREE.PerspectiveCamera();
  camera.position.z = 5;
  const points = new THREE.Points(batch.geometry, batch.material);
  points.frustumCulled = false;
  const sprite = new THREE.Sprite(ray.material);
  const ribbon = new THREE.Mesh(thrust.geometry, thrust.material);
  ribbon.frustumCulled = false;
  scene.add(points, sprite, ribbon);
  const { start, count } = batch.geometry.drawRange;
  const thrustRange = { ...thrust.geometry.drawRange };
  const { map, opacity } = ray.material;
  const autoClear = renderer.autoClear;
  // 正式貼圖可能尚未解碼，使用同色彩空間的透明像素，避免等待網路或顯示暖機畫面。
  const pixel = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  pixel.colorSpace = THREE.SRGBColorSpace;
  pixel.needsUpdate = true;
  try {
    renderer.autoClear = true;
    batch.geometry.setDrawRange(0, 1);
    // 預配置的頂點全為透明。提交退化的三角形暖機，不會顯示在遊戲。
    thrust.geometry.setDrawRange(0, 3);
    ray.material.map = pixel;
    ray.material.opacity = 0;
    renderer.render(scene, camera);
  } finally {
    renderer.autoClear = autoClear;
    batch.geometry.setDrawRange(start, count);
    thrust.geometry.setDrawRange(thrustRange.start, thrustRange.count);
    ray.material.map = map;
    ray.material.opacity = opacity;
    pixel.dispose();
  }
}
