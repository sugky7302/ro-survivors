import * as THREE from 'three';
import type { BattleSkillSlotState } from '../../model/battle-state';

const WIDTH = 46;
const FADE_MS = 180;

export function castingProgress(slot: Pick<BattleSkillSlotState, 'castingMs' | 'castingTotalMs'>): number | undefined {
  const remaining = slot.castingMs ?? 0;
  const total = slot.castingTotalMs ?? 0;
  if (remaining <= 0 || total <= 0) return undefined;
  return THREE.MathUtils.clamp(1 - remaining / total, 0, 1);
}

type BarPart = THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
type CastBar = {
  readonly group: THREE.Group;
  readonly back: BarPart;
  readonly fill: BarPart;
  readonly shine: BarPart;
  slot: number;
  fadeMs: number;
};

/** soul_linker OG：角色上方的詠唱進度與施放後淡出。 */
export class BattleCastBars {
  private readonly geometry = new THREE.PlaneGeometry(1, 1);
  private readonly bars = new Map<string, CastBar>();
  private readonly direction = new THREE.Vector3();

  constructor(private readonly scene: THREE.Object3D) {}

  render(
    skills: readonly BattleSkillSlotState[], camera: THREE.Camera, x: number, ground: number, z: number, deltaMs: number,
  ): void {
    const active = new Set<string>();
    for (const skill of skills) {
      const progress = castingProgress(skill);
      if (progress === undefined) continue;
      let bar = this.bars.get(skill.id);
      if (!bar) {
        bar = this.create();
        this.bars.set(skill.id, bar);
      }
      active.add(skill.id);
      bar.slot = active.size - 1;
      bar.fadeMs = 0;
      const width = progress * WIDTH;
      bar.fill.scale.x = bar.shine.scale.x = width;
      bar.fill.position.x = bar.shine.position.x = (width - WIDTH) / 2;
      bar.fill.visible = bar.shine.visible = width > 0;
    }

    camera.getWorldDirection(this.direction);
    const tilt = Math.max(0.5, Math.hypot(this.direction.x, this.direction.z));
    for (const [id, bar] of this.bars) {
      if (!active.has(id)) bar.fadeMs += deltaMs;
      if (bar.fadeMs >= FADE_MS) {
        this.remove(id, bar);
        continue;
      }
      const opacity = 1 - bar.fadeMs / FADE_MS;
      bar.group.position.set(x, ground + (100 + bar.slot * 8) / tilt, z);
      bar.group.quaternion.copy(camera.quaternion);
      bar.back.material.opacity = 0.85 * opacity;
      bar.fill.material.opacity = opacity;
      bar.shine.material.opacity = 0.4 * opacity;
    }
  }

  dispose(): void {
    for (const [id, bar] of this.bars) this.remove(id, bar);
    this.geometry.dispose();
  }

  private create(): CastBar {
    const group = new THREE.Group();
    group.name = 'cast-progress';
    const back = this.part(1053468, WIDTH + 2, 6, -2, 22);
    const fill = this.part(5230698, 0, 4, -2, 23);
    const shine = this.part(16777215, 0, 1.5, -0.75, 24);
    group.add(back, fill, shine);
    this.scene.add(group);
    return { group, back, fill, shine, slot: 0, fadeMs: 0 };
  }

  private part(color: number, width: number, height: number, y: number, order: number): BarPart {
    const mesh = new THREE.Mesh(this.geometry, new THREE.MeshBasicMaterial({
      color, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    }));
    mesh.scale.set(width, height, 1);
    mesh.position.y = y;
    mesh.renderOrder = order;
    return mesh;
  }

  private remove(id: string, bar: CastBar): void {
    this.bars.delete(id);
    bar.group.removeFromParent();
    bar.back.material.dispose();
    bar.fill.material.dispose();
    bar.shine.material.dispose();
  }
}
