import * as THREE from 'three';

import type { BattleBossDuel } from '../../model/battle-state';

/** 原作 pF 的決鬥邊界與木樁。 */
export class KoboldDuelVisual {
  readonly root = new THREE.Group();
  private readonly wood = new THREE.InstancedMesh(
    new THREE.ConeGeometry(7, 54, 4), new THREE.MeshBasicMaterial({ color: 0x8a5b32, transparent: true }), 28,
  );
  private readonly rim = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.05, 64),
    new THREE.MeshBasicMaterial({ color: 0x995e32, transparent: true, side: THREE.DoubleSide, depthWrite: false }),
  );
  private readonly transform = new THREE.Object3D();

  /** 建立可由共用首領場景掛載的柵欄與木樁。 */
  constructor() {
    this.rim.rotation.x = -Math.PI / 2;
    this.rim.position.y = 3;
    this.root.add(this.wood, this.rim);
  }

  /** 依這一步的有效範圍及地面高度更新木樁。 */
  update(duel: BattleBossDuel, floor: (x: number, y: number) => number): void {
    const ground = floor(duel.x, duel.y);
    this.root.position.set(duel.x, ground, duel.y);
    this.rim.scale.setScalar(duel.radius);
    this.rim.material.opacity = 0.8 * duel.grow * duel.opacity;
    this.wood.material.opacity = duel.opacity;
    for (let index = 0; index < this.wood.count; index++) {
      const angle = 2 * Math.PI * index / this.wood.count;
      const x = Math.cos(angle) * duel.radius;
      const y = Math.sin(angle) * duel.radius;
      this.transform.position.set(x, floor(duel.x + x, duel.y + y) - ground + 27 * duel.grow, y);
      this.transform.scale.set(1, Math.max(0.001, duel.grow), 1);
      this.transform.rotation.y = angle;
      this.transform.updateMatrix();
      this.wood.setMatrixAt(index, this.transform.matrix);
    }
    this.wood.instanceMatrix.needsUpdate = true;
    this.wood.computeBoundingSphere();
  }

  /** 從場景卸下決鬥視覺並釋放其資源。 */
  dispose(): void {
    this.root.removeFromParent();
    this.wood.dispose();
    this.wood.geometry.dispose();
    this.wood.material.dispose();
    this.rim.geometry.dispose();
    this.rim.material.dispose();
  }
}

/** 旗幟影響範圍的材質與幾何。實例由共用首領視覺依首領 ID 重用。 */
export const koboldBannerRing = {
  color: 0xf7be49,
  opacity: 0.55,
  geometry: (radius: number) => new THREE.RingGeometry(radius * 0.96, radius, 64),
};
