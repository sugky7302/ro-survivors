import * as THREE from 'three';
import type { BattleEvent } from '@game/presentation';
import { isDirectMonsterHit } from '../battle-hit-feedback';
import type { BattleDisplaySettings } from '../../scene/battle-render-services';

/** 施放事件可攜帶呈現端校正過的接觸時點。回放的原始事件仍可使用。 */
type PierceCast = Extract<BattleEvent, { type: 'skill_cast' }>;

/** 已套用紙娃娃姿態的武器取樣，以及會中斷槍線的外觀及轉向識別。 */
interface PierceWeaponPose {
  readonly pierceWeaponRevision: number;
  readPierceWeaponTip(dx: number, dz: number, output: THREE.Vector3): boolean;
}

/** 已命中的穿刺星芒。命中後不依賴怪物或玩家的存活。 */
interface PierceImpact {
  readonly position: THREE.Vector3;
  dx: number;
  dz: number;
  start: number;
  tempo: number;
}

const STROKES = [
  { angle: -Math.PI / 30, length: 47, width: 3.2, opacity: 0.67 },
  { angle: Math.PI / 30, length: 56, width: 3.6, opacity: 0.75 },
  { angle: 0, length: 86, width: 5, opacity: 0.94 },
] as const;
const SPARKS = [
  [0.28, 0.18, 11], [0.61, -0.28, 9], [-0.26, 0.35, 8], [0.09, -0.54, 6], [0.42, 0.55, 7],
] as const;
const MAX_IMPACTS = 16;
const VERTICES_PER_DIAMOND = 6;
const MAX_VERTICES = (STROKES.length * 2 + MAX_IMPACTS * (4 + SPARKS.length)) * VERTICES_PER_DIAMOND;
const SILVER_BLUE = new THREE.Color(0x7caedf);
const WHITE_CORE = new THREE.Color(0xf3fbff);

/** 以接觸前的動作時間壓縮兩次前刺。第三刺由實際接觸或落空時點啟動。 */
export function pierceThrustTiming(contactDelayMs: number): { first: number; second: number; tempo: number } {
  const lead = Math.min(110, contactDelayMs);
  return { first: contactDelayMs - lead, second: contactDelayMs - lead / 2, tempo: lead / 110 || 1 };
}

/** 將三道槍線與命中星芒寫入一個有上限的場景緩衝區。場次結束時釋放繪製資源。 */
export class PierceVisuals {
  private readonly geometry = new THREE.BufferGeometry();
  private readonly material = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthTest: false, depthWrite: false,
    toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true,
  });
  private readonly mesh = new THREE.Mesh(this.geometry, this.material);
  private readonly positions = new THREE.BufferAttribute(new Float32Array(MAX_VERTICES * 3), 3)
    .setUsage(THREE.DynamicDrawUsage);
  private readonly colors = new THREE.BufferAttribute(new Float32Array(MAX_VERTICES * 4), 4)
    .setUsage(THREE.DynamicDrawUsage);
  private readonly impacts: PierceImpact[] = Array.from({ length: MAX_IMPACTS }, () => ({
    position: new THREE.Vector3(), dx: 0, dz: 0, start: -Infinity, tempo: 1,
  }));
  private readonly tip = new THREE.Vector3();
  private readonly contactPoint = new THREE.Vector3();
  private readonly end = new THREE.Vector3();
  private readonly start = new THREE.Vector3();
  private readonly view = new THREE.Vector3();
  private readonly normal = new THREE.Vector3();
  private readonly axis = new THREE.Vector3();
  private readonly midpoint = new THREE.Vector3();
  private readonly pausedEvents: BattleEvent[] = [];
  private vertices = 0;
  private nextImpact = 0;
  private cast?: PierceCast;
  private thrustActive = false;
  private castStart = 0;
  private contactAt = -Infinity;
  private contactReach = 0;
  private direction = 0;
  private aimX = 1;
  private aimZ = 0;
  private weaponRevision = 0;

  /** 共用一個材質和動態幾何。槍線在地面軌跡上方、傷害浮字下方。 */
  constructor(parent: THREE.Object3D, private readonly camera: THREE.Camera,
    private readonly ground: (x: number, z: number) => number) {
    this.geometry.setAttribute('position', this.positions);
    this.geometry.setAttribute('color', this.colors);
    this.mesh.name = 'pierce-visuals';
    this.mesh.renderOrder = 12;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    parent.add(this.mesh);
  }

  /** 借用繪製網格預編譯共用材質。實際作用範圍由幀更新管理。 */
  get shaderSource(): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> { return this.mesh; }

  /** 推進可見戰鬥時間。傷害事件開始命中星芒；施放事件只開始槍線。 */
  render(events: readonly BattleEvent[], now: number, direction: number, weapon: PierceWeaponPose,
    opacity: number, quality: BattleDisplaySettings['fxQuality'], reduced: boolean): void {
    this.readEvents(this.pausedEvents, now, direction, weapon.pierceWeaponRevision);
    this.pausedEvents.length = 0;
    this.readEvents(events, now, direction, weapon.pierceWeaponRevision);
    if (this.cast && (this.direction !== direction || this.weaponRevision !== weapon.pierceWeaponRevision)) {
      this.thrustActive = false;
    }
    this.vertices = 0;
    if (opacity > 0) {
      this.camera.getWorldDirection(this.view);
      this.drawImpacts(now, opacity, quality, reduced);
      this.drawThrusts(now, weapon, opacity, quality, reduced);
    }
    this.geometry.setDrawRange(0, this.vertices);
    this.mesh.visible = this.vertices > 0;
    if (!this.mesh.visible) return;
    for (const attribute of [this.positions, this.colors]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, this.vertices * attribute.itemSize);
      attribute.needsUpdate = true;
    }
  }

  /** 保留目前的頂點，直到恢復時再接收暫停後送到場景的連刺事件。 */
  pause(events: readonly BattleEvent[]): void {
    for (const event of events) {
      if ((event.type === 'skill_cast' || isDirectMonsterHit(event)) && event.skillId === 'pierce') {
        this.pausedEvents.push(event);
      }
    }
  }

  /** 依交付順序更新施放和命中。每次傷害都可借用一個星芒。 */
  private readEvents(events: readonly BattleEvent[], now: number, direction: number, weaponRevision: number): void {
    for (const event of events) {
      if (event.type === 'skill_cast' && event.skillId === 'pierce') {
        this.cast = event;
        this.thrustActive = true;
        this.castStart = now;
        this.contactAt = -Infinity;
        this.contactReach = 0;
        this.direction = direction;
        const facing = (direction - 6) * Math.PI / 4;
        const hasAim = event.dirX !== 0 || event.dirY !== 0;
        this.aimX = hasAim ? event.dirX : Math.cos(facing);
        this.aimZ = hasAim ? event.dirY : Math.sin(facing);
        this.weaponRevision = weaponRevision;
      } else if (isDirectMonsterHit(event) && event.skillId === 'pierce') {
        this.addImpact(event, now);
      }
    }
  }

  /** 在傷害發生時鎖定世界座標。致死或怪物移動不會拖動星芒。 */
  private addImpact(event: Extract<BattleEvent, { type: 'damage' }>, now: number): void {
    const cast = this.cast;
    if (cast && this.contactAt !== now) {
      this.contactAt = now;
      this.contactReach = 0;
    }
    const impact = this.impacts[this.nextImpact]!;
    this.nextImpact = (this.nextImpact + 1) % this.impacts.length;
    impact.position.set(event.x, this.ground(event.x, event.y) + 17, event.y);
    impact.dx = this.aimX;
    impact.dz = this.aimZ;
    impact.start = now;
    impact.tempo = pierceThrustTiming(cast?.contactDelayMs ?? 0).tempo;
    if (!cast) return;
    const reach = (event.x - cast.x) * this.aimX + (event.y - cast.y) * this.aimZ;
    if (reach <= this.contactReach) return;
    this.contactReach = reach;
    this.contactPoint.copy(impact.position);
  }

  /** 依接觸事件校正主刺；無傷害的施放在預定接觸時收束，不產生星芒。 */
  private drawThrusts(now: number, weapon: PierceWeaponPose, opacity: number,
    quality: BattleDisplaySettings['fxQuality'], reduced: boolean): void {
    const cast = this.cast;
    if (!cast || !this.thrustActive) return;
    // 舊事件沒有接觸預告，只能在傷害回饋到達時呈現主刺。
    if (cast.contactDelayMs === undefined && this.contactAt === -Infinity) return;
    const delay = cast.contactDelayMs ?? 0;
    const { first, second, tempo } = pierceThrustTiming(delay);
    const contact = this.contactAt === -Infinity ? this.castStart + delay : this.contactAt;
    const duration = (quality === 'low' ? 64 : quality === 'mid' ? 77 : 90) * tempo;
    if (now >= contact + duration) {
      this.thrustActive = false;
      return;
    }
    const firstIndex = reduced || delay === 0 ? 2 : 0;
    if (now < (firstIndex === 2 ? contact : this.castStart + first)) return;
    if (!weapon.readPierceWeaponTip(this.aimX, this.aimZ, this.tip)) return;
    for (let index = firstIndex; index < STROKES.length; index += 1) {
      const start = index === 2 ? contact : this.castStart + (index === 0 ? first : second);
      // 暫停期間抵達的接觸可能先於本地視覺時鐘。跳過尚未出現的前刺，避免主刺後又重新出手。
      if (index < 2 && start >= contact) continue;
      const age = now - start;
      if (age < 0 || age >= duration) continue;
      const stroke = STROKES[index]!;
      const life = age / duration;
      const weight = reduced ? 0.85 : (0.62 + 0.38 * Math.min(1, age / (25 * tempo))) * (1 - life ** 2);
      const dx = this.aimX * Math.cos(stroke.angle) - this.aimZ * Math.sin(stroke.angle);
      const dz = this.aimZ * Math.cos(stroke.angle) + this.aimX * Math.sin(stroke.angle);
      if (index === 2 && this.contactReach > 0) {
        this.aimMainThrust(dx, dz);
      } else {
        this.end.set(this.tip.x + dx * stroke.length, this.tip.y, this.tip.z + dz * stroke.length);
      }
      const width = stroke.width * (reduced ? 1 : 1 - life * 0.64);
      this.diamond(this.tip, this.end, width, SILVER_BLUE, opacity * weight * stroke.opacity, 0.30);
      this.diamond(this.tip, this.end, width * 0.43, WHITE_CORE, opacity * weight * stroke.opacity, 0.42);
    }
  }

  /** 保留刺擊的前向分量。南北向的武器影格離開身體中線時，將主刺導向實際落點。 */
  private aimMainThrust(dx: number, dz: number): void {
    const towardX = this.contactPoint.x - this.tip.x;
    const towardZ = this.contactPoint.z - this.tip.z;
    const forward = towardX * dx + towardZ * dz;
    const length = Math.max(20, forward + 8);
    const sideways = towardZ * dx - towardX * dz;
    // 矛尖靠近矮怪時限制落差，避免橫刺垂直折進怪物腳下。
    const lift = THREE.MathUtils.clamp(this.contactPoint.y - this.tip.y, -length * 0.45, length * 0.45);
    this.end.set(this.tip.x + dx * length - dz * sideways, this.tip.y + lift,
      this.tip.z + dz * length + dx * sideways);
  }

  /** 畫出偏向刺擊方向的星芒。高品質多畫兩片火花，減少動態效果只保留固定星芒。 */
  private drawImpacts(now: number, opacity: number, quality: BattleDisplaySettings['fxQuality'], reduced: boolean): void {
    for (const { position, dx, dz, start, tempo } of this.impacts) {
      const age = (now - start) / tempo;
      const duration = quality === 'low' ? 120 : quality === 'mid' ? 145 : 176;
      if (age < 0 || age >= duration) continue;
      const life = age / duration;
      const alpha = opacity * (reduced ? 0.82 : (0.65 + 0.35 * Math.min(1, age / 30)) * (1 - life ** 1.5));
      const width = reduced ? 1 : 1 - life * 0.55;
      this.start.set(position.x - dx * 13, position.y, position.z - dz * 13);
      this.end.set(position.x + dx * 19, position.y, position.z + dz * 19);
      this.diamond(this.start, this.end, 4.8 * width, SILVER_BLUE, alpha, 0.41);
      this.diamond(this.start, this.end, 2.2 * width, WHITE_CORE, alpha, 0.41);
      this.start.set(position.x + dz * 5, position.y - 6, position.z - dx * 5);
      this.end.set(position.x - dz * 5, position.y + 7, position.z + dx * 5);
      this.diamond(this.start, this.end, 2.6 * width, SILVER_BLUE, alpha * 0.87, 0.46);
      this.diamond(this.start, this.end, 1.15 * width, WHITE_CORE, alpha * 0.89, 0.46);
      const sparkCount = reduced || quality === 'low' ? 0 : quality === 'mid' ? 3 : SPARKS.length;
      for (let n = 0; n < sparkCount; n += 1) {
        const [forward, sideways, length] = SPARKS[n]!;
        const x = dx * forward - dz * sideways;
        const z = dz * forward + dx * sideways;
        const travel = 13 + 31 * life;
        this.start.set(position.x + x * travel, position.y + sideways * travel * 0.65, position.z + z * travel);
        this.end.set(this.start.x + x * length, this.start.y + sideways * 4, this.start.z + z * length);
        this.diamond(this.start, this.end, 1.1, WHITE_CORE, alpha * 0.57, 0.45);
      }
    }
  }

  /** 以兩個相接的三角形生成前後收尖的輪廓。相機視線決定可見寬度。 */
  private diamond(from: THREE.Vector3, to: THREE.Vector3, width: number, color: THREE.Color,
    alpha: number, center: number): void {
    this.axis.subVectors(to, from);
    this.normal.crossVectors(this.axis, this.view).normalize().multiplyScalar(width);
    this.midpoint.copy(from).addScaledVector(this.axis, center);
    const { x, y, z } = this.midpoint;
    const { x: nx, y: ny, z: nz } = this.normal;
    this.vertex(from.x, from.y, from.z, color, alpha * 0.45);
    this.vertex(x + nx, y + ny, z + nz, color, alpha);
    this.vertex(x - nx, y - ny, z - nz, color, alpha);
    this.vertex(x - nx, y - ny, z - nz, color, alpha);
    this.vertex(x + nx, y + ny, z + nz, color, alpha);
    this.vertex(to.x, to.y, to.z, color, alpha * 0.86);
  }

  /** 追加一個頂點至預配置的當幀範圍。 */
  private vertex(x: number, y: number, z: number, color: THREE.Color, alpha: number): void {
    const i = this.vertices++;
    this.positions.setXYZ(i, x, y, z);
    this.colors.setXYZW(i, color.r, color.g, color.b, alpha);
  }

  /** 捨棄上一次戰鬥的槍線與星芒，並保留場景緩衝區供重用。 */
  clear(): void {
    this.cast = undefined;
    this.thrustActive = false;
    this.aimX = 1;
    this.aimZ = 0;
    this.pausedEvents.length = 0;
    for (const impact of this.impacts) impact.start = -Infinity;
    this.mesh.visible = false;
  }

  /** 從場景移除批次網格並釋放 GPU 資源。 */
  dispose(): void {
    this.clear();
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}
