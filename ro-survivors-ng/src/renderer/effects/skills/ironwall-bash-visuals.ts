import {
  DoubleSide, Mesh, MeshBasicMaterial, Shape, ShapeGeometry, Vector3, type Camera, type Group,
} from 'three';
import type { BattleEvent } from '@game/presentation';

/** 一塊盾面或鐵片，使用各自的透明度，幾何則由場景共用。 */
interface IronwallPiece {
  readonly mesh: Mesh<ShapeGeometry, MeshBasicMaterial>;
  readonly duration: number;
  readonly scale: number;
  age: number;
}

/** 以面向相機的實心多邊形保持盾形完整，讓不同地形上的輪廓一致。 */
function silhouette(points: readonly (readonly [number, number])[]): ShapeGeometry {
  const shape = new Shape();
  points.forEach(([x, y], index) => index === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y));
  shape.closePath();
  return new ShapeGeometry(shape);
}

/** 呈現立盾、碎裂及命中鐵片。每個效果都由實際接觸事件提供世界座標。 */
export class IronwallBashVisuals {
  private readonly pieces: IronwallPiece[] = [];
  private readonly shield = silhouette([[-0.55, 0.35], [0, 0.58], [0.55, 0.35], [0.47, -0.15], [0, -0.65], [-0.47, -0.15]]);
  private readonly shard = silhouette([[-0.64, 0], [0.25, 0.14], [0.55, 0], [0.16, -0.18]]);
  private readonly reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

  /** 接到正式技能圖層。出場時間以戰鬥呈現時鐘為準。 */
  constructor(
    private readonly group: Group,
    private readonly ground: (x: number, y: number) => number,
    private readonly camera?: Camera,
  ) {}

  /** 只接收鐵壁重槌事件。盾面落在玩家身側，鐵片依命中點取高。 */
  add(event: Extract<BattleEvent, { type: 'fx' }>): boolean {
    const { x, y, targetX, targetY } = event;
    const duration = event.durationMs ?? 400;
    if (event.fx === 'fx_ironwall_raise') {
      const dx = (targetX ?? x + 1) - x;
      const dy = (targetY ?? y) - y;
      const distance = Math.hypot(dx, dy) || 1;
      const horizontal = this.camera ? new Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion) : new Vector3(1, 0, 0);
      const side = dx * horizontal.x + dy * horizontal.z >= 0 ? 1 : -1;
      const shieldX = x + horizontal.x * side * 43 + dx / distance * 13;
      const shieldY = y + horizontal.z * side * 43 + dy / distance * 13;
      this.piece(this.shield, shieldX, shieldY, 39, 58, 0xedfaff, duration, 0, 9);
      this.piece(this.shield, shieldX, shieldY, 40, 48, 0x335d75, duration, 0, 10);
      this.piece(this.shard, shieldX, shieldY, 41, 33, 0xffca70, duration, 0.6, 11);
      return true;
    }
    if (event.fx === 'fx_ironwall_break') {
      for (let index = 0; index < 6; index++) {
        const angle = index * Math.PI / 3;
        const reach = index % 2 === 0 ? 30 : 43;
        this.piece(this.shard, x + Math.cos(angle) * reach, y + Math.sin(angle) * reach,
          23 + index * 4, 35, index % 2 ? 0xffca70 : 0xc7f1ff, duration, angle, 9);
      }
      return true;
    }
    if (event.fx === 'fx_ironwall_shard' && targetX !== undefined && targetY !== undefined) {
      const direction = new Vector3(targetX - x, 0, targetY - y);
      if (this.camera) direction.applyQuaternion(this.camera.quaternion.clone().invert());
      const angle = Math.atan2(direction.y, direction.x);
      const travel = Math.hypot(targetX - x, targetY - y);
      const length = Math.max(28, Math.min(84, travel * 0.68));
      const nearImpact = travel > 24 ? Math.min(0.27, 24 / travel) : 0;
      const trailX = targetX - (targetX - x) * nearImpact;
      const trailY = targetY - (targetY - y) * nearImpact;
      this.piece(this.shard, trailX, trailY, 20, length, 0xfcd489, duration * 0.78, angle, 9);
      this.piece(this.shard, targetX, targetY, 24, 32, 0xe0f4ff, duration, angle + 1.2, 10);
      return true;
    }
    return false;
  }

  /** 低動態保留靜止形狀與淡出。正常模式只擴展輪廓，命中點保持在原地。 */
  update(dt: number, opacity: number): void {
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const piece = this.pieces[i]!;
      piece.age += dt;
      const progress = piece.age / piece.duration;
      if (progress >= 1) {
        piece.mesh.removeFromParent();
        piece.mesh.material.dispose();
        this.pieces.splice(i, 1);
        continue;
      }
      const fade = Math.min(1, (1 - progress) * 2);
      piece.mesh.material.opacity = fade * opacity;
      const scale = this.reducedMotion?.matches ? 1 : 0.92 + Math.min(progress * 0.32, 0.14);
      piece.mesh.scale.setScalar(piece.scale * scale);
    }
  }

  /** 場景卸載時釋放所有材質與共用幾何。 */
  dispose(): void {
    this.update(Infinity, 0);
    this.shield.dispose();
    this.shard.dispose();
  }

  /** 避免深度測試切開輪廓，並使用低於頭目預警的透明排序。 */
  private piece(geometry: ShapeGeometry, x: number, y: number, height: number,
    scale: number, color: number, duration: number, rotation: number, order: number): void {
    const mesh = new Mesh(geometry, new MeshBasicMaterial({
      color, transparent: true, depthTest: false, depthWrite: false, side: DoubleSide, toneMapped: false,
    }));
    mesh.position.set(x, this.ground(x, y) + height, y);
    mesh.scale.setScalar(scale);
    if (this.camera) mesh.quaternion.copy(this.camera.quaternion);
    mesh.rotateZ(rotation);
    mesh.renderOrder = order;
    mesh.name = 'ironwall-bash';
    this.group.add(mesh);
    this.pieces.push({ mesh, duration, scale, age: 0 });
  }
}
