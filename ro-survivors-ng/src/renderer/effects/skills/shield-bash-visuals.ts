import * as THREE from 'three';
import type { BattleProjectileState } from '@game/presentation';
import { shieldPlateGeometry, shieldPlateMaterial } from './shield-bash-model';

/** 模擬的地面座標。投影到 Three.js 時，第二軸是世界 Z。 */
type Point = { readonly x: number; readonly y: number };
/** 沿用技能場景的時間軸。持有者在到期或換場時釋放這個實例。 */
interface TimedEffect {
  age: number;
  readonly duration: number;
  /** 只根據可見遊戲時間更新，暫停時可重複繪製同一幀。 */
  frame(age: number, opacity: number): void;
  /** 從場景移除本次特效，不釋放跨實例共享的幾何。 */
  dispose(): void;
}

/** 以頂點色和透明度把多條光帶烘成單一繪製批次。 */
class Traces {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly indices: number[] = [];
  private readonly color = new THREE.Color();

  /** 左右邊緣依序成對加入，新光帶的首點不能連回上一條。 */
  pair(a: number[], b: number[], color: number, opacity: number, step: number): void {
    const i = this.positions.length / 3;
    this.positions.push(...a, ...b);
    this.color.setHex(color);
    const { r, g, b: blue } = this.color;
    this.colors.push(r, g, blue, opacity, r, g, blue, opacity);
    if (step > 0) this.indices.push(i - 2, i - 1, i, i - 1, i + 1, i);
  }

  /** 回傳只有位置與 RGBA 頂點色的網格，交由所屬戰場管理。 */
  finish(): THREE.BufferGeometry {
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    shape.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 4));
    shape.setIndex(this.indices);
    return shape;
  }
}

/** 在盾牌後方沿飛行反方向拉出細長風痕，負 Z 的一個單位代表當前整段尾跡。 */
function windGeometry(): THREE.BufferGeometry {
  const lines = new Traces();
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const x = side * (14 - 6 * t);
      const y = side * (17 + 8 * Math.sin(t * Math.PI) - 6 * t);
      const w = 4.2 * (1 - t);
      lines.pair([x, y - w, -t], [x, y + w, -t], 0x55cfff, .55 * (1 - t), i);
    }
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const x = side * (14 - 6 * t);
      const y = side * (19 + 8 * Math.sin(t * Math.PI) - 6 * t);
      const w = 1.6 * (1 - t);
      lines.pair([x, y - w, -t], [x, y + w, -t], side > 0 ? 0xffedac : 0xb7faff, 1 - t, i);
    }
  }
  return lines.finish();
}

/** 在受擊點展開兩段尖端收細的月牙，外側碎片只沿衝擊方向飛散。 */
function impactGeometry(sparks: boolean): THREE.BufferGeometry {
  const fan = new Traces();
  for (const [radius, width, color, alpha] of [[25, 6, 0xff8e21, .62], [23, 2.8, 0xfff4c1, 1],
    [33, 1.25, 0x8ddcff, .88]] as const) {
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const angle = (t - .5) * (radius > 30 ? 1.95 : 2.78);
      const dx = Math.cos(angle), dy = Math.sin(angle);
      const taper = Math.sin(t * Math.PI);
      const x = radius * dx + 4, y = radius * dy;
      const w = width * taper;
      fan.pair([x - w * dx, y - w * dy, 0], [x + w * dx, y + w * dy, 0], color, alpha * taper, i);
    }
  }
  if (sparks) {
    for (const [angle, reach, length] of [[-1.22, 50, 10], [-.68, 51, 17], [-.28, 43, 8],
      [.04, 60, 20], [.57, 46, 12], [.95, 57, 18], [1.36, 42, 8]] as const) {
      const dx = Math.cos(angle), dy = Math.sin(angle);
      for (const [i, size] of [0, 1.8, .12].entries()) {
        const r = reach - length * (1 - i / 2);
        fan.pair([r * dx - size * dy, r * dy + size * dx, 0],
          [r * dx + size * dy, r * dy - size * dx, 0], i === 0 ? 0xff8127 : 0xffed94, i === 0 ? .15 : 1, i);
      }
    }
  }
  return fan.finish();
}

/** 光帶共用幾何，但各自控制透明度，避免不同時間發射的盾互相蓋掉淡出進度。 */
function lightMesh(geometry: THREE.BufferGeometry, name: string): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, vertexColors: true, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, forceSinglePass: true,
  }));
  mesh.name = name;
  return mesh;
}

/** 只管理盾牌衝擊的視覺資源。成形、實際飛行及有效命中各依其事件時鐘播放。 */
export class ShieldBashVisuals {
  private plate?: THREE.BufferGeometry;
  private wind?: THREE.BufferGeometry;
  private sparks?: THREE.BufferGeometry;
  private arc?: THREE.BufferGeometry;
  private impacts = 0;
  private projectiles: readonly BattleProjectileState[] = [];

  /** 由技能圖層借出世界相機及地面高度。低畫質與減少動態使用靜態盾面和單次短弧。 */
  constructor(
    private readonly group: THREE.Group,
    private readonly camera: THREE.Camera,
    private readonly ground: (x: number, z: number) => number,
    private readonly reduced: () => boolean,
  ) {}

  /** 只借用本幀投射物，以便多面盾同時命中時找出最接近該落點的飛行方向。 */
  track(projectiles: readonly BattleProjectileState[]): void {
    this.projectiles = projectiles;
  }

  /** 建立當次盾牌。外層保留飛行方位，內層略向鏡頭仰起以露出金屬側緣與徽章。 */
  private shield() {
    const node = new THREE.Group();
    node.name = 'shield-bash-model';
    const plate = new THREE.Mesh(this.plate ??= shieldPlateGeometry(), shieldPlateMaterial());
    plate.name = 'shield-bash-steel';
    node.add(plate);
    this.group.add(node);
    const { camera, ground } = this;
    return {
      node, plate,
      /** 盾面向前傾斜的角度會隨蓄力與衝刺改變，並以相機實際俯角校正。 */
      pose(x: number, z: number, angle: number, opacity: number, tilt: number, sweep: number, lead = 0): void {
        const y = ground(x, z) + 39;
        node.position.set(x, y, z);
        const dx = camera.position.x - x, dz = camera.position.z - z;
        const yaw = Math.atan2(dx, dz);
        const pitch = Math.atan2(camera.position.y - y, Math.hypot(dx, dz));
        const diff = Math.PI / 2 - angle - yaw;
        // 直接朝鏡頭反向發射時，避免跨過負 π 使兩幀盾面突然左右翻轉。
        const turn = THREE.MathUtils.clamp(Math.atan2(Math.sin(diff), Math.max(.22, Math.cos(diff))), -Math.PI / 3, Math.PI / 3);
        node.rotation.y = yaw + turn;
        plate.rotation.set(-pitch * .74 + tilt, -turn * .56, -.09 * turn, 'YXZ');
        const heading = Math.PI / 2 - angle - node.rotation.y;
        plate.position.set(lead * Math.sin(heading), 0, lead * Math.cos(heading));
        plate.material.uniforms['opacity']!.value = opacity;
        plate.material.uniforms['sweep']!.value = sweep;
      },
      /** 只釋放此盾的材質，跨階段共用的頂點資料保留到離場。 */
      dispose(): void {
        node.removeFromParent();
        plate.material.dispose();
      },
    };
  }

  /** 蓄力時跟隨角色，向前架盾、短暫收回，再於投射物起點交接。 */
  form(player: () => Point, angle: number, duration: number): TimedEffect {
    const shield = this.shield();
    const reduced = this.reduced;
    return {
      age: 0, duration,
      /** 總長沿用施放事件。最後一格對齊實際的 48 單位發射點。 */
      frame(age, opacity) {
        const t = Math.min(1, age / duration);
        const calm = reduced();
        const raise = THREE.MathUtils.smoothstep(t, 0, .33);
        const pull = THREE.MathUtils.smoothstep(t, .52, .84);
        const punch = THREE.MathUtils.smoothstep(t, .84, 1);
        const distance = calm ? 48 : 36 + 24 * raise - 23 * pull + 11 * punch;
        const p = player();
        shield.node.scale.setScalar(calm ? 1 : .54 + .46 * raise);
        shield.pose(p.x + Math.cos(angle) * distance, p.y + Math.sin(angle) * distance, angle,
          Math.min(1, t * 6) * opacity, calm ? 0 : (1 - raise) * .34 - pull * .1 + punch * .2,
          calm ? -100 : -49 + t * 117);
      },
      dispose: shield.dispose,
    };
  }

  /** 僅沿模擬的當前投射物實體移動，尾跡不得伸過起點，消失時一併移除。 */
  flight() {
    const shield = this.shield();
    const trail = this.reduced() ? undefined : lightMesh(this.wind ??= windGeometry(), 'shield-bash-wind');
    if (trail) shield.node.add(trail);
    const reduced = this.reduced;
    return {
      /** 依投射物已走時間控制短促前傾，位置不提前越過命中判定。 */
      frame(p: BattleProjectileState, opacity: number): void {
        const age = Math.max(0, p.maxTtlMs - p.ttlMs);
        const calm = reduced();
        const thrust = calm ? 0 : Math.max(0, 1 - age / 165);
        const alpha = opacity * Math.min(1, p.ttlMs / 65);
        shield.node.scale.setScalar(1 + thrust * .1);
        // 碰撞判定先由投射圓前緣接觸。盾緣在判定半徑內前壓，幾何原點仍跟隨實際投射物。
        const lead = Math.min(31, Math.max(0, p.radius - 36)) * THREE.MathUtils.smoothstep(age, 0, 105);
        shield.pose(p.x, p.y, p.angle, alpha, .13 * thrust, calm ? -100 : -45 + age * .43, lead);
        if (trail) {
          trail.position.copy(shield.plate.position);
          const length = Math.min(112, lead + age * Math.hypot(p.vx, p.vy) / 1000);
          trail.visible = !calm && length > 1;
          trail.rotation.y = Math.PI / 2 - p.angle - shield.node.rotation.y;
          trail.scale.z = length;
          trail.material.opacity = alpha;
        }
      },
      /** 軌跡由這面盾獨佔，跟隨投射物一起回收。 */
      dispose(): void {
        trail?.material.dispose();
        shield.dispose();
      },
    };
  }

  /** 只接受真實命中，穿透密集怪群時最多保留六個短弧。末幀已移除的投射物改依角色方向。 */
  impact(point: Point, player: Point): TimedEffect | undefined {
    if (this.impacts >= 6) return;
    let angle = Math.atan2(point.y - player.y, point.x - player.x);
    let nearest = Infinity;
    for (const p of this.projectiles) {
      if (p.skillId !== 'shield_bash' || p.owner !== 'player') continue;
      const d = (p.x - point.x) ** 2 + (p.y - point.y) ** 2;
      if (d < nearest) { nearest = d; angle = p.angle; }
    }
    const calm = this.reduced();
    const shape = calm ? this.arc ??= impactGeometry(false) : this.sparks ??= impactGeometry(true);
    const flash = lightMesh(shape, 'shield-bash-impact');
    flash.position.set(point.x, this.ground(point.x, point.y) + 21, point.y);
    const { camera } = this;
    const direction = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
    const local = new THREE.Vector3();
    this.group.add(flash);
    this.impacts++;
    return {
      age: 0, duration: 260,
      /** 受擊點固定在世界座標，光弧沿投射物方向投影，鏡頭轉動時同步修正。 */
      frame(age, opacity) {
        const t = age / 260;
        local.copy(direction).transformDirection(camera.matrixWorldInverse);
        flash.quaternion.copy(camera.quaternion);
        flash.rotateZ(Math.atan2(local.y, local.x));
        flash.scale.setScalar(calm ? .84 : .56 + .72 * (1 - (1 - t) ** 3));
        flash.material.opacity = opacity * (calm ? .72 : 1) * (1 - t * t);
      },
      dispose: () => {
        flash.removeFromParent();
        flash.material.dispose();
        this.impacts--;
      },
    };
  }

  /** 由場景結束時回收懶載入的共用幾何，不保留上一幀的戰況。 */
  dispose(): void {
    this.plate?.dispose();
    this.wind?.dispose();
    this.sparks?.dispose();
    this.arc?.dispose();
    this.projectiles = [];
  }
}
