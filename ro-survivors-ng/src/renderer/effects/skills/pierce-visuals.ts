import * as THREE from 'three';
import type { BattleEvent } from '@game/presentation';
import { TridentPierceVisuals } from './trident-pierce-visuals';
import { isDirectMonsterHit } from '../battle-hit-feedback';
import type { BattleDisplaySettings } from '../../scene/battle-render-services';

/** 施放事件可攜帶呈現端校正過的接觸時點。回放的原始事件仍可使用。 */
type PierceCast = Extract<BattleEvent, { type: 'skill_cast' }>;

/** 已套用紙娃娃姿態的武器取樣，以及會中斷槍線的外觀及轉向識別。 */
interface PierceWeaponPose {
  readonly pierceWeaponRevision: number;
  /** 從當幀武器圖層取得矛尖的世界座標。 */
  readPierceWeaponTip(dx: number, dz: number, output: THREE.Vector3): boolean;
  /** 量測角色在標準化畫面座標中的高度。 */
  readPierceHeight(): number;
}

/** 已命中的穿刺星芒。命中後不依賴怪物或玩家的存活。 */
interface PierceImpact {
  readonly position: THREE.Vector3;
  readonly origin: THREE.Vector3;
  start: number;
  tempo: number;
}

const STROKES = [
  { angle: Math.PI / 30, length: 0.8, width: 0.12 },
  { angle: -Math.PI / 30, length: 0.8, width: 0.12 },
  { angle: 0, length: 1.3, width: 0.2 },
] as const;
const SPARK_ANGLES = [-1.12, -0.74, -0.37, 0.24, 0.53, 0.91, 2.68];
const MAX_IMPACTS = 16;
const MAX_VERTICES = (STROKES.length * 4 + MAX_IMPACTS * (6 + SPARK_ANGLES.length * 2) + 18 * 9 + 1) * 6;
const DARK_BLUE = new THREE.Color(0x153d85);
const ICE_BLUE = new THREE.Color(0x219cff);
const WAKE_BLUE = new THREE.Color(0x59ceff);
const TRIDENT_STEEL = new THREE.Color(0xffcf77);
const WHITE_CORE = new THREE.Color(0xf5fcff);
const ZERO = new THREE.Vector2();
const MAX_THRUST_ANGLE = THREE.MathUtils.degToRad(25);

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
    position: new THREE.Vector3(), origin: new THREE.Vector3(), start: -Infinity, tempo: 1,
  }));
  private readonly tip = new THREE.Vector3();
  private readonly contactPoint = new THREE.Vector3();
  private readonly end = new THREE.Vector3();
  private readonly start = new THREE.Vector3();
  private readonly tips = STROKES.map(() => new THREE.Vector3());
  private readonly anchored = STROKES.map(() => false);
  private readonly target = new THREE.Vector3();
  private readonly origin = new THREE.Vector3();
  private readonly point = new THREE.Vector3();
  private readonly worldVertex = new THREE.Vector3();
  private readonly axis = new THREE.Vector2();
  private readonly castAxis = new THREE.Vector2();
  private aspect = 1;
  private height = 0.2;
  private readonly pausedEvents: BattleEvent[] = [];
  private vertices = 0;
  private nextImpact = 0;
  private readonly trident: TridentPierceVisuals;
  private readonly projectTrident = this.project.bind(this);
  private readonly paintTrident = this.diamond.bind(this);
  private cast?: PierceCast;
  private thrustActive = false;
  private castStart = 0;
  private contactAt = -Infinity;
  private aimedAtContact = false;
  private direction = 0;
  private aimX = 1;
  private aimZ = 0;
  private weaponRevision = 0;

  /** 共用一個材質和動態幾何。槍線在地面軌跡上方、傷害浮字下方。 */
  constructor(parent: THREE.Group, private readonly camera: THREE.Camera,
    private readonly ground: (x: number, z: number) => number) {
    this.trident = new TridentPierceVisuals(parent, ground, camera);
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
    if (this.trident.isContact(now)) {
      const foundTip = weapon.readPierceWeaponTip(this.aimX, this.aimZ, this.tip);
      this.trident.anchorMuzzle(now, foundTip ? this.tip : undefined);
    }
    this.vertices = 0;
    if (opacity > 0 && (this.thrustActive || this.impacts.some(hit => now - hit.start < 176) || this.trident.active(now))) {
      this.camera.updateMatrixWorld();
      this.aspect = this.camera.projectionMatrix.elements[5]! / this.camera.projectionMatrix.elements[0]!;
      this.height = weapon.readPierceHeight() || this.height;
      if (!this.trident.isReady(now) && (!Number.isFinite(this.contactAt) || !this.trident.isContact(this.contactAt))) {
        this.drawThrusts(now, weapon, opacity, quality, reduced);
      }
      this.drawImpacts(now, opacity, quality, reduced);
    }
    this.trident.draw(now, this.height, opacity, quality, reduced, this.projectTrident, this.paintTrident);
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
      if (((event.type === 'skill_cast' || isDirectMonsterHit(event)) && event.skillId === 'pierce') ||
          (event.type === 'fx' && (event.fx === 'fx_trident_lance' || event.fx === 'fx_trident_pin' || event.fx === 'fx_trident_ready'))) {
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
        this.aimedAtContact = false;
        this.anchored.fill(false);
        this.direction = direction;
        const facing = (direction - 6) * Math.PI / 4;
        const hasAim = event.dirX !== 0 || event.dirY !== 0;
        this.aimX = hasAim ? event.dirX : Math.cos(facing);
        this.aimZ = hasAim ? event.dirY : Math.sin(facing);
        this.weaponRevision = weaponRevision;
      } else if (event.type === 'fx' && this.trident.add(event, now) && event.fx !== 'fx_trident_ready') {
        this.thrustActive = false;
      } else if (isDirectMonsterHit(event) && event.skillId === 'pierce' && event.part !== 'tridentPierce') {
        this.addImpact(event, now);
      }
    }
  }

  /** 在傷害發生時鎖定世界座標。致死或怪物移動不會拖動星芒。 */
  private addImpact(event: Extract<BattleEvent, { type: 'damage' }>, now: number): void {
    const cast = this.cast;
    const impact = this.impacts[this.nextImpact]!;
    this.nextImpact = (this.nextImpact + 1) % this.impacts.length;
    impact.position.set(event.x, this.ground(event.x, event.y) + 20, event.y);
    if (this.anchored[2]) impact.origin.copy(this.tips[2]!);
    else if (cast) impact.origin.set(cast.x, this.ground(cast.x, cast.y) + 26, cast.y);
    else impact.origin.set(event.x - 1, impact.position.y, event.y);
    impact.start = now;
    impact.tempo = pierceThrustTiming(cast?.contactDelayMs ?? 0).tempo;
    if (cast && this.contactAt !== now) {
      this.contactAt = now;
      this.aimedAtContact = true;
      this.contactPoint.copy(impact.position);
    }
  }

  /** 以接觸落點作為三刺的共同目標，並依畫面比例保留前兩刺的速度殘影。 */
  private drawThrusts(now: number, weapon: PierceWeaponPose, opacity: number,
    quality: BattleDisplaySettings['fxQuality'], reduced: boolean): void {
    const cast = this.cast;
    if (!cast || !this.thrustActive) return;
    if (cast.contactDelayMs === undefined && this.contactAt === -Infinity) return;
    const delay = cast.contactDelayMs ?? 0;
    const { first, second, tempo } = pierceThrustTiming(delay);
    const contact = this.contactAt === -Infinity ? this.castStart + delay : this.contactAt;
    const tail = (quality === 'low' ? 64 : quality === 'mid' ? 77 : 90) * tempo;
    if (now >= contact + tail) {
      this.thrustActive = false;
      return;
    }
    const x = cast.contactPoint?.x ?? cast.x + this.aimX * 122;
    const z = cast.contactPoint?.y ?? cast.y + this.aimZ * 122;
    if (this.aimedAtContact) this.target.copy(this.contactPoint);
    else this.target.set(x, this.ground(x, z) + 20, z);
    this.project(this.target, this.target);
    this.projectCastAxis(cast);
    for (let index = reduced || delay === 0 ? 2 : 0; index < STROKES.length; index++) {
      const main = index === 2;
      const start = main ? contact : this.castStart + (index === 0 ? first : second);
      // 暫停時已抵達的接觸可能比視覺時鐘早。略過尚未開始的前刺。
      if (!main && start >= contact) continue;
      const age = now - start;
      if (age < 0 || (!main && now >= contact + tail * 0.62)) continue;
      const anchor = this.tips[index]!;
      if (!this.anchored[index]) {
        if (!weapon.readPierceWeaponTip(this.aimX, this.aimZ, this.tip)) continue;
        anchor.copy(this.tip);
        this.anchored[index] = true;
      }
      this.project(anchor, this.origin);
      this.axis.set(this.target.x - this.origin.x, this.target.y - this.origin.y);
      const distance = this.axis.length();
      const drift = distance > 1e-5 ? Math.atan2(this.castAxis.cross(this.axis), this.castAxis.dot(this.axis)) : 0;
      const stroke = STROKES[index]!;
      // 為前兩刺保留微偏角，避免陡角夾限後兩道槍光重疊。
      const trident = this.trident.isReady(now);
      const spreadAngle = stroke.angle * (trident ? 2.15 : 1);
      const limit = MAX_THRUST_ANGLE - Math.abs(spreadAngle);
      const angle = THREE.MathUtils.clamp(drift, -limit, limit) + spreadAngle;
      this.axis.copy(this.castAxis).rotateAround(ZERO, angle);
      // 變招的第二道前刺比第一道更厚、穿得更遠。第三刺仍由接觸事件畫出。
      const followThrough = trident && index === 1;
      const through = this.height * (main ? 0.22 : followThrough ? 0.15 : 0.03);
      const length = Math.max(distance + through, stroke.length * this.height);
      const retreat = Math.min(this.height * 0.34, Math.max(0, length - distance - through));
      const nx = -this.axis.y;
      const ny = this.axis.x;
      // 以命中點為旋轉基準。矛尖過高時，起點隨夾角退向角色，仍保留原槍線長度與穿出距離。
      const beforeHit = distance + retreat;
      this.start.set(this.target.x - this.axis.x * beforeHit, this.target.y - this.axis.y * beforeHit, this.target.z);
      this.end.set(this.start.x + this.axis.x * length, this.start.y + this.axis.y * length, this.target.z);
      if (main && now === this.contactAt) {
        for (const impact of this.impacts) {
          if (impact.start === now) impact.origin.set(this.start.x / this.aspect, this.start.y, this.start.z).unproject(this.camera);
        }
      }
      const afterContact = Math.max(0, now - contact) / tail;
      const alpha = reduced ? opacity : opacity * (main ? 1 - Math.max(0, age / tail - 0.30) ** 1.2
        : Math.max(0, 0.46 + 0.54 * (1 - Math.min(1, age / (53 * tempo))) - afterContact * 0.68));
      const residual = !main && now >= contact;
      const width = this.height * stroke.width * 0.5 * (residual ? 0.66 : 1) *
        (reduced ? 1 : 1 - afterContact * (main ? 0.55 : 0.4)) * (trident ? (followThrough ? 1.62 : 1.36) : 1);
      if (!reduced) {
        // 前兩道殘影朝各自外側展開，避免第三刺接觸時在手機上疊成一條。
        const side = index === 1 ? -1 : 1;
        const spread = side * (residual ? this.height * 0.088 : width * 0.9);
        this.point.set(this.start.x + nx * spread, this.start.y + ny * spread, this.start.z);
        this.diamond(this.point, this.end, width * 1.08, WAKE_BLUE, alpha * (residual ? 0.62 : 0.38), 0.24);
      }
      this.diamond(this.start, this.end, width * 1.11, DARK_BLUE, alpha * 0.82, 0.38);
      this.diamond(this.start, this.end, width, trident ? TRIDENT_STEEL : ICE_BLUE, alpha, 0.38);
      this.diamond(this.start, this.end, width * 0.43, WHITE_CORE, alpha, 0.42);
    }
  }

  /** 以角色與接觸點相同的離地高度量測出手方向，避免矛尖抬高或低俯改變瞄準基準。 */
  private projectCastAxis(cast: PierceCast): void {
    this.origin.set(cast.x, this.ground(cast.x, cast.y) + 20, cast.y);
    this.project(this.origin, this.origin);
    this.castAxis.set(this.target.x - this.origin.x, this.target.y - this.origin.y);
    if (this.castAxis.lengthSq() < 1e-10) {
      const x = cast.x + this.aimX * 122;
      const z = cast.y + this.aimZ * 122;
      this.point.set(x, this.ground(x, z) + 20, z);
      this.project(this.point, this.point);
      this.castAxis.set(this.point.x - this.origin.x, this.point.y - this.origin.y);
    }
    this.castAxis.normalize();
  }

  /** 在受擊閃白上畫出輪廓清楚的星芒。降低特效品質時優先減少火花。 */
  private drawImpacts(now: number, opacity: number, quality: BattleDisplaySettings['fxQuality'], reduced: boolean): void {
    for (const { position, origin, start, tempo } of this.impacts) {
      const age = (now - start) / tempo;
      const duration = quality === 'low' ? 120 : quality === 'mid' ? 145 : 176;
      if (age < 0 || age >= duration || this.trident.isContact(start)) continue;
      const life = age / duration;
      const alpha = opacity * (reduced ? 0.88 : (0.92 + 0.08 * Math.min(1, age / 24)) * (1 - life ** 1.4));
      const size = this.height * (reduced ? 0.78 : 1 - life * 0.36);
      this.project(position, this.target);
      this.project(origin, this.origin);
      this.axis.set(this.target.x - this.origin.x, this.target.y - this.origin.y).normalize();
      if (this.axis.lengthSq() < 1e-6) this.axis.set(1, 0);
      const { x, y } = this.axis;
      this.impactRay(x, y, size * 0.36, size * 0.45, size * 0.124, alpha);
      this.impactRay(-y, x, size * 0.25, size * 0.28, size * 0.077, alpha * 0.94);
      const sparkCount = reduced || quality === 'low' ? 0 : quality === 'mid' ? 5 : SPARK_ANGLES.length;
      for (let n = 0; n < sparkCount; n++) {
        const angle = SPARK_ANGLES[n]!;
        const dx = x * Math.cos(angle) - y * Math.sin(angle);
        const dy = y * Math.cos(angle) + x * Math.sin(angle);
        const travel = this.height * (0.26 + life * (0.31 + (n % 3) * 0.07));
        const length = size * (0.15 + (n % 3) * 0.04);
        this.start.set(this.target.x + dx * travel, this.target.y + dy * travel, this.target.z);
        this.end.set(this.start.x + dx * length, this.start.y + dy * length, this.target.z);
        this.diamond(this.start, this.end, size * 0.034, ICE_BLUE, alpha * 0.83, 0.38);
        this.diamond(this.start, this.end, size * 0.018, WHITE_CORE, alpha * 0.9, 0.40);
      }
    }
  }

  /** 讓十字星芒的冰藍邊界蓋在閃白上，保留近白中心。 */
  private impactRay(dx: number, dy: number, back: number, forward: number, width: number, alpha: number): void {
    const { x, y, z } = this.target;
    this.start.set(x - dx * back, y - dy * back, z);
    this.end.set(x + dx * forward, y + dy * forward, z);
    this.diamond(this.start, this.end, width * 1.16, DARK_BLUE, alpha * 0.92, back / (back + forward));
    this.diamond(this.start, this.end, width, ICE_BLUE, alpha, back / (back + forward));
    this.diamond(this.start, this.end, width * 0.45, WHITE_CORE, alpha, back / (back + forward));
  }

  /** 把世界座標換成等比例畫面座標，使角度及寬度不受桌面或直向畫布拉伸。 */
  private project(world: THREE.Vector3, output: THREE.Vector3): void {
    output.copy(world).project(this.camera);
    output.x *= this.aspect;
  }

  /** 在畫面平面繪製雙尖槍光，再轉回世界座標交給既有的分層繪製流程。 */
  private diamond(from: THREE.Vector3, to: THREE.Vector3, width: number, color: THREE.Color,
    alpha: number, center: number): void {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const scale = width / (Math.hypot(dx, dy) || 1);
    const x = from.x + dx * center;
    const y = from.y + dy * center;
    const z = from.z;
    const nx = -dy * scale;
    const ny = dx * scale;
    this.vertex(from.x, from.y, z, color, alpha * 0.62);
    this.vertex(x + nx, y + ny, z, color, alpha);
    this.vertex(x - nx, y - ny, z, color, alpha);
    this.vertex(x - nx, y - ny, z, color, alpha);
    this.vertex(x + nx, y + ny, z, color, alpha);
    this.vertex(to.x, to.y, z, color, alpha);
  }

  /** 追加一個頂點至預配置的當幀範圍。 */
  private vertex(x: number, y: number, z: number, color: THREE.Color, alpha: number): void {
    const i = this.vertices++;
    this.worldVertex.set(x / this.aspect, y, z).unproject(this.camera);
    this.positions.setXYZ(i, this.worldVertex.x, this.worldVertex.y, this.worldVertex.z);
    this.colors.setXYZW(i, color.r, color.g, color.b, alpha);
  }

  /** 捨棄上一次戰鬥的槍線與星芒，並保留場景緩衝區供重用。 */
  clear(): void {
    this.cast = undefined;
    this.trident.clear();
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
    this.trident.dispose();
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}
