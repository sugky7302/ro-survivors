import * as THREE from 'three';
import type { BattleSkillSlotState } from '@game/presentation';

const WIDTH = 46;
const MECHANISM = 'story-mechanism';
const FADE_MS = 180;

/** 回傳零到一的詠唱進度。詠唱已結束或沒有有效總時長時不顯示。 */
export function castingProgress(slot: Pick<BattleSkillSlotState, 'castingMs' | 'castingTotalMs'>): number | undefined {
  const remaining = slot.castingMs ?? 0;
  const total = slot.castingTotalMs ?? 0;
  if (remaining <= 0 || total <= 0) return undefined;
  return THREE.MathUtils.clamp(1 - remaining / total, 0, 1);
}

/** 詠唱條的單一色層。各色層共用平面幾何並分別控制透明度。 */
type BarPart = THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
/** 記錄同一技能的底色、進度、高光與停止詠唱後的淡出時間。 */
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

  /** 指定進度條掛載的場景，首次詠唱時才配置色層。 */
  constructor(private readonly scene: THREE.Object3D) {}

  /** 角色頭頂第一列保留給進行中的機關，技能詠唱依序往上排列。 */
  render(
    skills: readonly BattleSkillSlotState[], camera: THREE.Camera, x: number, ground: number, z: number, deltaMs: number,
    mechanismProgress?: number,
  ): void {
    const active = new Set<string>();
    if (mechanismProgress !== undefined) this.showProgress(MECHANISM, mechanismProgress, active);
    for (const skill of skills) {
      const progress = castingProgress(skill);
      if (progress !== undefined) this.showProgress(skill.id, progress, active);
    }

    camera.getWorldDirection(this.direction);
    const tilt = Math.max(0.5, Math.hypot(this.direction.x, this.direction.z));
    for (const [id, bar] of this.bars) {
      if (!active.has(id)) {
        // 中斷機關要立即清掉舊進度。技能淡出時避開仍在使用的列。
        if (id === MECHANISM) {
          this.remove(id, bar);
          continue;
        }
        bar.slot = Math.max(active.size, bar.slot);
        bar.fadeMs += deltaMs;
      }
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

  /** 重用每項進度的網格，從左端向右填滿。 */
  private showProgress(id: string, progress: number, active: Set<string>): void {
    let bar = this.bars.get(id);
    if (!bar) {
      bar = this.create(id);
      this.bars.set(id, bar);
    }
    bar.slot = active.size;
    active.add(id);
    bar.fadeMs = 0;
    const width = progress * WIDTH;
    bar.fill.scale.x = bar.shine.scale.x = width;
    bar.fill.position.x = bar.shine.position.x = (width - WIDTH) / 2;
    bar.fill.visible = bar.shine.visible = width > 0;
  }

  /** 移除所有進度條並釋放共用平面幾何。 */
  dispose(): void {
    for (const [id, bar] of this.bars) this.remove(id, bar);
    this.geometry.dispose();
  }

  /** 建立面向鏡頭的進度條，依序疊放底色、進度與高光。 */
  private create(id: string): CastBar {
    const group = new THREE.Group();
    group.name = id === MECHANISM ? 'mechanism-progress' : 'cast-progress';
    const back = this.part(1053468, WIDTH + 2, 6, -2, 22);
    const fill = this.part(id === MECHANISM ? 0xffc239 : 5230698, 0, 4, -2, 23);
    const shine = this.part(16777215, 0, 1.5, -0.75, 24);
    group.add(back, fill, shine);
    this.scene.add(group);
    return { group, back, fill, shine, slot: 0, fadeMs: 0 };
  }

  /** 以指定繪製順序建立色層，避免透明部分遮住其他進度條。 */
  private part(color: number, width: number, height: number, y: number, order: number): BarPart {
    const mesh = new THREE.Mesh(this.geometry, new THREE.MeshBasicMaterial({
      color, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    }));
    mesh.scale.set(width, height, 1);
    mesh.position.y = y;
    mesh.renderOrder = order;
    return mesh;
  }

  /** 清除指定技能的色層與材質，保留其他技能共用的幾何。 */
  private remove(id: string, bar: CastBar): void {
    this.bars.delete(id);
    bar.group.removeFromParent();
    bar.back.material.dispose();
    bar.fill.material.dispose();
    bar.shine.material.dispose();
  }
}
