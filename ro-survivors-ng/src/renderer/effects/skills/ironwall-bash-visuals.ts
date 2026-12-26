import {
  BoxGeometry, ExtrudeGeometry, Group, MathUtils, Mesh, MeshBasicMaterial, Shape, Vector3, type BufferGeometry,
} from 'three';
import type { BattleEvent, BattlePlayerState } from '@game/presentation';

/** 碎片可散落在牆邊，也可飛向已結算的命中座標。 */
interface IronFragment {
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>;
  readonly from: Vector3;
  readonly to: Vector3;
  age: number;
  life: number;
  travel: number;
  spin: number;
  height: number;
}

const WALL_OFFSET = 59;
const RISE_MS = 230;
const INACTIVE = Infinity;
const HOLD_COLORS = [0x426c86, 0x172e45, 0xe3b66a, 0xc3deec];
const FRAGMENT_COUNT = 18;

/** 壓有厚度和斜面的鋼板。共用前面及側面著色。 */
function plate(width: number, height: number, depth: number): ExtrudeGeometry {
  const s = new Shape();
  s.moveTo(-width / 2, 0);
  s.lineTo(width / 2, 0);
  s.lineTo(width / 2, height - 7);
  s.lineTo(width / 2 - 6, height);
  s.lineTo(-width / 2 + 6, height);
  s.lineTo(-width / 2, height - 7);
  s.closePath();
  return new ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSegments: 1, bevelSize: 2, bevelThickness: 2 });
}

/** 將位置與方向保留在世界座標。牆腳依地勢擺位，頭目預警可蓋住特效。 */
export class IronwallBashVisuals {
  private readonly plates = [plate(34, 60, 12), plate(27, 48, 9)];
  private readonly beam = new BoxGeometry(25, 5, 4);
  private readonly shard = plate(10, 19, 4);
  private readonly steel = HOLD_COLORS.map(color => new MeshBasicMaterial({
    color, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
  }));
  private readonly held: Group;
  private readonly hurled: Group;
  private readonly fragments: IronFragment[];
  private readonly throwFrom = new Vector3();
  private readonly throwTo = new Vector3();
  private readonly rupture = new Vector3();
  private age = INACTIVE;
  private throwAge = INACTIVE;
  private throwMs = 120;
  private ruptureX = Infinity;
  private ruptureY = Infinity;
  private aim = 0;
  private aimLocked = false;
  private fragmentHead = 0;

  /** 預先配置兩面牆及碎片池。未使用的模型保持隱藏。 */
  constructor(
    private readonly group: Group,
    private readonly ground: (x: number, y: number) => number,
  ) {
    this.held = this.buildWall('ironwall-held');
    this.hurled = this.buildWall('ironwall-hurled');
    this.fragments = Array.from({ length: FRAGMENT_COUNT }, (_, i) => {
      const mesh = new Mesh(this.shard, this.steel[i % 3 === 0 ? 2 : 3]!);
      mesh.visible = false;
      mesh.renderOrder = 2;
      mesh.name = 'ironwall-fragment';
      group.add(mesh);
      return { mesh, from: new Vector3(), to: new Vector3(), age: INACTIVE, life: 0, travel: 1, spin: 0, height: 0 };
    });
  }

  /** 區分立盾、整片撞地及反擊。鐵片的落點採用受傷目標的座標。 */
  add(event: Extract<BattleEvent, { type: 'fx' }>): boolean {
    const { x, y, targetX = x, targetY = y, fx } = event;
    const angle = Math.atan2(targetX - x, targetY - y);
    switch (fx) {
      case 'fx_ironwall_raise':
        this.age = 0;
        this.aim = angle;
        this.aimLocked = true;
        return true;
      case 'fx_ironwall_throw':
        if (this.held.visible) this.throwFrom.copy(this.held.position);
        else this.front(this.throwFrom, x, y, angle);
        this.throwTo.set(targetX, this.ground(targetX, targetY) + 6, targetY);
        this.hurled.rotation.set(0, angle, 0);
        this.throwAge = 0;
        this.throwMs = Math.max(20, event.durationMs ?? 120);
        this.held.visible = false;
        return true;
      case 'fx_ironwall_break':
      case 'fx_ironwall_land': {
        if (fx === 'fx_ironwall_land') {
          this.rupture.set(x, this.ground(x, y) + 8, y);
          this.throwAge = INACTIVE;
        } else if (this.held.visible) {
          this.rupture.copy(this.held.position);
        } else {
          this.front(this.rupture, x, y, angle);
        }
        this.ruptureX = x;
        this.ruptureY = y;
        for (let i = 0; i < 7; i++) {
          const heading = i * 2.4 + angle;
          const reach = 32 + (i % 3) * 15;
          this.fragment(this.rupture, this.rupture.x + Math.sin(heading) * reach,
            this.rupture.z + Math.cos(heading) * reach, 9, 420 + i * 25, 370, 38 + 6 * i, heading);
        }
        this.held.visible = false;
        return true;
      }
      case 'fx_ironwall_shard':
      case 'fx_ironwall_chip':
        if (x !== this.ruptureX || y !== this.ruptureY) this.rupture.set(x, this.ground(x, y), y);
        this.fragment(this.rupture, targetX, targetY, 18, 410,
          fx === 'fx_ironwall_shard' ? 120 : 85, 31, angle + 0.7);
        return true;
      default: return false;
    }
  }

  /** 牆腳跟隨角色。橫向移動會調整朝向，靜止時保留最近一次落槌方向。 */
  update(player: Pick<BattlePlayerState, 'x' | 'y' | 'facingX' | 'facingY' | 'moving' | 'ironwallShield' | 'dead'>,
    dt: number, opacity: number, reduced: boolean, windingUp = false, warning = false): void {
    for (const material of this.steel) material.opacity = opacity * (warning ? 0.62 : 1);
    const flying = this.throwAge < this.throwMs;
    this.held.visible = !!player.ironwallShield && !player.dead && !flying && (!windingUp || this.held.visible);
    if (this.held.visible) {
      if (!this.aimLocked || player.moving) this.aim = Math.atan2(player.facingX, player.facingY);
      this.held.rotation.y = this.aim;
      this.front(this.held.position, player.x, player.y, this.aim);
      const progress = reduced ? 1 : Math.min(1, this.age / RISE_MS);
      this.held.scale.y = 0.14 + 0.86 * (1 - (1 - progress) ** 3);
      this.age += dt;
    }
    this.hurled.visible = flying && !player.dead;
    if (this.hurled.visible) {
      const portion = reduced ? 1 : MathUtils.clamp(this.throwAge / this.throwMs, 0, 1);
      this.hurled.position.lerpVectors(this.throwFrom, this.throwTo, portion);
      this.hurled.position.y += Math.sin(portion * Math.PI) * (reduced ? 0 : 55);
      this.hurled.rotation.x = -portion * 1.52;
      this.throwAge += dt;
    }
    for (const fragment of this.fragments) {
      fragment.mesh.visible = fragment.age < fragment.life;
      if (!fragment.mesh.visible) continue;
      const t = reduced ? 1 : Math.min(1, fragment.age / fragment.travel);
      fragment.mesh.position.lerpVectors(fragment.from, fragment.to, t);
      fragment.mesh.position.y += Math.sin(Math.PI * t) * fragment.height;
      fragment.mesh.rotation.set(t * fragment.spin, fragment.spin * (1 + t), t);
      fragment.mesh.scale.setScalar(Math.min(1, 0.06 * (fragment.life - fragment.age)));
      fragment.age += dt;
    }
  }

  /** 重新定位或離場時捨棄尚未落地的特效。 */
  clear(): void {
    this.held.visible = this.hurled.visible = false;
    this.age = this.throwAge = INACTIVE;
    this.aimLocked = false;
    for (const { mesh } of this.fragments) mesh.visible = false;
    for (const fragment of this.fragments) fragment.age = INACTIVE;
  }

  /** 釋放共用幾何及材質，並從場景移除各個實例。 */
  dispose(): void {
    this.clear();
    this.held.removeFromParent();
    this.hurled.removeFromParent();
    for (const { mesh } of this.fragments) mesh.removeFromParent();
    for (const geometry of [...this.plates, this.beam, this.shard]) geometry.dispose();
    for (const material of this.steel) material.dispose();
  }

  /** 中央厚板與兩側外張鋼板連接成一面有轉角的牆。 */
  private buildWall(name: string): Group {
    const wall = new Group();
    wall.name = name;
    wall.visible = false;
    for (const side of [0, -1, 1]) {
      const panel = new Group();
      panel.position.set(side * 28.5, 0, side ? -5 : 0);
      panel.rotation.y = side * 0.36;
      const mesh = new Mesh(this.plates[side ? 1 : 0]!, this.steel.slice(0, 2));
      mesh.renderOrder = 1;
      panel.add(mesh);
      for (const face of [-1, 1]) {
        const beam = new Mesh(this.beam, this.steel[side ? 3 : 2]!);
        beam.position.set(0, side ? 38 : 49, face > 0 ? (side ? 10 : 13) : -2);
        beam.renderOrder = 1;
        panel.add(beam);
      }
      wall.add(panel);
    }
    this.group.add(wall);
    return wall;
  }

  /** 把牆腳放在角色前方，取地形高度以免切穿地表。 */
  private front(point: Vector3, x: number, y: number, angle: number): void {
    const px = x + Math.sin(angle) * WALL_OFFSET;
    const py = y + Math.cos(angle) * WALL_OFFSET;
    point.set(px, this.ground(px, py) + 1, py);
  }

  /** 重用一塊最早的鐵片。定位只在觸發時讀地形。 */
  private fragment(from: Vector3, x: number, y: number,
    lift: number, life: number, travel: number, height: number, spin: number): void {
    const piece = this.fragments[this.fragmentHead]!;
    this.fragmentHead = (this.fragmentHead + 1) % this.fragments.length;
    piece.from.copy(from);
    piece.from.y += 27;
    piece.to.set(x, this.ground(x, y) + lift, y);
    piece.life = life;
    piece.travel = travel;
    piece.height = height;
    piece.spin = spin;
    piece.age = 0;
  }
}
