import * as THREE from 'three';

/** 繪製同一場景的不透明普通光球。透明特效需要逐枚排序，交由原特效層處理。 */
export class ProjectileBatch {
  private mesh?: THREE.InstancedMesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  private readonly transform = new THREE.Matrix4();

  /** 將這一幀的可見光球寫入同一個實例緩衝區。空幀只隱藏批次，保留容量給下一波。 */
  render(layer: THREE.Group, points: readonly THREE.Vector2Like[]): void {
    if (!points.length) {
      if (this.mesh) {
        this.mesh.count = 0;
        this.mesh.visible = false;
      }
      return;
    }
    if (!this.mesh || this.mesh.instanceMatrix.count < points.length) {
      const previous = this.mesh;
      const capacity = THREE.MathUtils.ceilPowerOfTwo(points.length);
      const mesh = new THREE.InstancedMesh(
        previous?.geometry ?? new THREE.SphereGeometry(6, 8, 8),
        previous?.material ?? new THREE.MeshBasicMaterial({ color: 0xffdd88 }),
        capacity,
      );
      mesh.name = 'battle-projectile-batch';
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      // 光球位置每幀改變。不可沿用 Three.js 第一次算出的包圍球剔除整批。
      mesh.frustumCulled = false;
      previous?.removeFromParent();
      previous?.dispose();
      this.mesh = mesh;
      layer.add(mesh);
    }
    const mesh = this.mesh;
    mesh.visible = true;
    mesh.count = points.length;
    for (let i = 0; i < points.length; i++) {
      const point = points[i]!;
      mesh.setMatrixAt(i, this.transform.makeTranslation(point.x, 0, point.y));
    }
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceMatrix.addUpdateRange(0, points.length * 16);
    mesh.instanceMatrix.needsUpdate = true;
  }

  /** 離場時釋放實例緩衝區及批次獨有的幾何與材質。重複呼叫不會再次釋放。 */
  dispose(): void {
    const mesh = this.mesh;
    if (!mesh) return;
    mesh.removeFromParent();
    mesh.dispose();
    mesh.geometry.dispose();
    mesh.material.dispose();
    this.mesh = undefined;
  }
}
