import * as THREE from 'three';
import type { BattleProjectileState, BattleZoneState } from '../../model/battle-state';

/** 視覺物件以模擬 ID 保存，並於同一 ID 結束時釋放。 */
type CombatFieldVisual<T> = { readonly frame: (state: T, opacity: number) => void; readonly dispose: () => void };

/** 共用場景貼圖和精靈操作，讓各種特效沿用同一份 GPU 資源。 */
interface SkillFieldAssets {
  fileTexture(id: string): THREE.Texture | null;
  sprite(blending: THREE.Blending): THREE.Sprite;
  place(sprite: THREE.Sprite, x: number, y: number, height: number): void;
  removeSprites(sprites: readonly THREE.Sprite[]): void;
}

/** 管理依模擬識別碼持續存在的技能投射物與區域。 */
export class SkillFieldVisuals {
  private readonly skillProjectiles = new Map<number, CombatFieldVisual<BattleProjectileState>>();
  private readonly skillZones = new Map<number, CombatFieldVisual<BattleZoneState>>();

  /** 使用技能場景的快取。在場景釋放快取前清理投射物與區域。 */
  constructor(
    private readonly group: THREE.Group,
    private readonly camera: THREE.Camera,
    private readonly ground: (x: number, y: number) => number,
    private readonly assets: SkillFieldAssets,
  ) {}


  /** 投射物的材質依技能選擇，位置沿既有的碰撞中心更新。 */
  syncSkillProjectiles(projectiles: readonly BattleProjectileState[], opacity: number): void {
    const visible = new Set<number>();
    for (const projectile of projectiles) {
      if (projectile.owner !== 'player') continue;
      let visual = this.skillProjectiles.get(projectile.id);
      if (!visual) {
        visual = this.createSkillProjectile(projectile);
        if (!visual) continue;
        this.skillProjectiles.set(projectile.id, visual);
      }
      visible.add(projectile.id);
      visual.frame(projectile, opacity);
    }
    for (const [id, visual] of this.skillProjectiles) {
      if (visible.has(id)) continue;
      visual.dispose();
      this.skillProjectiles.delete(id);
    }
  }

  /** 自訂投射物存在時，場景可跳過同 ID 的通用球體。 */
  hasSkillProjectile(id: number): boolean {
    return this.skillProjectiles.has(id);
  }

  /** 同步聖光環繞球及地面場，使用區域自己的位置和剩餘時間。 */
  syncSkillZones(zones: readonly BattleZoneState[], opacity: number): void {
    const active = new Set<number>();
    for (const zone of zones) {
      let visual = this.skillZones.get(zone.id);
      if (!visual) {
        visual = this.createSkillZone(zone);
        if (!visual) continue;
        this.skillZones.set(zone.id, visual);
      }
      active.add(zone.id);
      visual.frame(zone, opacity);
    }
    for (const [id, visual] of this.skillZones) {
      if (active.has(id)) continue;
      visual.dispose();
      this.skillZones.delete(id);
    }
  }

  /** 自訂環繞球和地面場存在時，場景可跳過同 ID 的通用外圈。 */
  hasSkillZone(id: number): boolean {
    return this.skillZones.has(id);
  }

  /** 原作投石使用 tex_stone。盾擊及衝鋒箭用與原作同方向的立體輪廓。 */
  private createSkillProjectile(projectile: BattleProjectileState): CombatFieldVisual<BattleProjectileState> | undefined {
    if (projectile.skillId === 'throw_stone') {
      const stone = this.assets.fileTexture('tex_stone');
      if (!stone) return undefined;
      const sprite = this.assets.sprite(THREE.NormalBlending);
      sprite.name = 'throw-stone-flight';
      sprite.material.map = stone;
      return {
        frame: (p, opacity) => {
          this.assets.place(sprite, p.x, p.y, 34);
          sprite.scale.setScalar(23);
          sprite.material.rotation = (p.maxTtlMs - p.ttlMs) * 0.01;
          sprite.material.opacity = opacity;
          sprite.visible = Boolean(stone.image);
        },
        dispose: () => this.assets.removeSprites([sprite]),
      };
    }
    if (projectile.skillId === 'shield_bash') {
      const shield = this.makeShieldVisual();
      return {
        frame: (p, opacity) => {
          shield.mesh.position.set(p.x, this.ground(p.x, p.y) + 39, p.y);
          this.orientShield(shield.mesh, p.angle);
          shield.opacity(opacity);
        },
        dispose: shield.dispose,
      };
    }
    if (projectile.skillId !== 'arrow_repel') return undefined;
    const trail = new THREE.CylinderGeometry(1, 20, 110, 16, 1, true);
    trail.rotateZ(-Math.PI / 2);
    trail.translate(-38, 0, 0);
    const material = new THREE.MeshBasicMaterial({
      color: 0xa6dfff, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(trail, material);
    mesh.name = 'arrow-repel-flight';
    this.group.add(mesh);
    return {
      frame: (p, opacity) => {
        mesh.position.set(p.x, this.ground(p.x, p.y) + 27, p.y);
        mesh.rotation.y = -p.angle;
        material.opacity = 0.6 * opacity * Math.min(1, p.ttlMs / 150);
      },
      dispose: () => {
        mesh.removeFromParent();
        trail.dispose();
        material.dispose();
      },
    };
  }

  /** 聖光使用發光球。聖水、十字區域與撒菱使用各自的地面幾何。 */
  private createSkillZone(zone: BattleZoneState): CombatFieldVisual<BattleZoneState> | undefined {
    if (zone.skillId === 'ruwach') {
      const texture = this.assets.fileTexture('tex_alpha_down');
      if (!texture) return undefined;
      const halo = this.assets.sprite(THREE.AdditiveBlending);
      const core = this.assets.sprite(THREE.AdditiveBlending);
      halo.name = core.name = 'ruwach-orb';
      halo.material.map = core.material.map = texture;
      halo.material.color.setHex(0x609aff);
      core.material.color.setHex(0xe7fbff);
      return {
        frame: (z, opacity) => {
          this.assets.place(halo, z.x, z.y, 28);
          core.position.copy(halo.position);
          halo.scale.setScalar(82);
          core.scale.setScalar(27);
          halo.material.opacity = 0.57 * opacity;
          core.material.opacity = opacity;
          halo.visible = core.visible = Boolean(texture.image);
        },
        dispose: () => this.assets.removeSprites([halo, core]),
      };
    }
    const aqua = zone.skillId === 'aqua_benedicta';
    const signum = zone.skillId === 'signum_crucis';
    const caltrops = zone.skillId === 'caltrops';
    if (!aqua && !signum && !caltrops) return undefined;
    const group = new THREE.Group();
    group.name = `${zone.skillId}-ground`;
    const material = new THREE.MeshBasicMaterial({
      color: aqua ? 0x78dfff : signum ? 0xffd36a : 0xcdd4d7,
      opacity: 0.58, transparent: true, side: THREE.DoubleSide, depthWrite: false,
    });
    const ring = new THREE.RingGeometry(aqua ? 0.78 : 0.93, 1, 40);
    const marking = caltrops ? new THREE.TetrahedronGeometry(0.22) : new THREE.PlaneGeometry(signum ? 0.12 : 0.85, 0.8);
    if (!caltrops) {
      const mesh = new THREE.Mesh(ring, material);
      mesh.rotation.x = -Math.PI / 2;
      group.add(mesh);
    }
    for (let index = 0; index < (caltrops ? 5 : 2); index++) {
      const detail = new THREE.Mesh(marking, material);
      if (caltrops) {
        const angle = index * 2.4;
        detail.position.set(Math.cos(angle) * 0.53, 0.12, Math.sin(angle) * 0.53);
        detail.rotation.y = angle;
      } else {
        detail.rotation.set(-Math.PI / 2, 0, index * Math.PI / 2);
        detail.position.y = 0.01;
        if (aqua) detail.scale.setScalar(0.34 + 0.27 * index);
      }
      group.add(detail);
    }
    this.group.add(group);
    return {
      frame: (z, opacity) => {
        group.position.set(z.x, this.ground(z.x, z.y) + 3, z.y);
        group.scale.setScalar(z.radius);
        const age = z.maxTtlMs - z.ttlMs;
        material.opacity = (0.51 + (aqua ? 0.14 * Math.sin(age * 0.008) : 0)) * opacity
          * Math.min(1, z.ttlMs / 280);
      },
      dispose: () => {
        group.removeFromParent();
        ring.dispose();
        marking.dispose();
        material.dispose();
      },
    };
  }

  /** 建立有盾形輪廓的兩層模型。成形與飛行共用材質外觀。 */
  /** 建立盾牌網格。呼叫端在該效果到期時釋放它。 */
  makeShieldVisual() {
    const shape = new THREE.Shape();
    shape.moveTo(-22, 27);
    shape.lineTo(22, 27);
    shape.lineTo(22, 2);
    shape.quadraticCurveTo(22, -14, 0, -28);
    shape.quadraticCurveTo(-22, -14, -22, 2);
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: 4, steps: 1, bevelThickness: 1.3, bevelSize: 1.1, bevelSegments: 1, curveSegments: 8,
    });
    const faceGeometry = new THREE.ShapeGeometry(shape);
    const rim = new THREE.MeshBasicMaterial({ color: 0xffce66, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const face = new THREE.MeshBasicMaterial({ color: 0xc26327, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Group();
    const border = new THREE.Mesh(geometry, rim);
    const center = new THREE.Mesh(faceGeometry, face);
    center.scale.set(0.84, 0.86, 1);
    center.position.z = 5.4;
    mesh.add(border, center);
    mesh.name = 'shield-bash-model';
    this.group.add(mesh);
    return {
      mesh,
      /** 將同一透明度套用在盾緣與盾面。 */
      opacity(value: number): void {
        rim.opacity = face.opacity = value;
      },
      /** 釋放兩層盾牌共用的形狀與各自材質。 */
      dispose(): void {
        mesh.removeFromParent();
        geometry.dispose();
        faceGeometry.dispose();
        rim.dispose();
        face.dispose();
      },
    };
  }

  /** 限制盾牌和相機的夾角，保留飛行方向的同時讓盾面清楚可見。 */
  /** 依飛行角度與鏡頭位置調整盾牌面向。 */
  orientShield(mesh: THREE.Group, angle: number): void {
    const cameraYaw = Math.atan2(this.camera.position.x - mesh.position.x, this.camera.position.z - mesh.position.z);
    const facing = Math.PI / 2 - angle;
    const relative = THREE.MathUtils.euclideanModulo(facing - cameraYaw + Math.PI, 2 * Math.PI) - Math.PI;
    mesh.rotation.y = cameraYaw + THREE.MathUtils.clamp(relative, -Math.PI / 3, Math.PI / 3);
  }

  /** 釋放仍存活的投射物與區域。貼圖由技能場景持有。 */
  dispose(): void {
    for (const visual of this.skillProjectiles.values()) visual.dispose();
    for (const visual of this.skillZones.values()) visual.dispose();
    this.skillProjectiles.clear();
    this.skillZones.clear();
  }
}
