import {
  BoxGeometry, Color, DoubleSide, Float32BufferAttribute, IcosahedronGeometry, InstancedMesh, Object3D,
  type Camera, type ShaderMaterial, type Texture, ExtrudeGeometry, Group, MathUtils, Mesh, MeshBasicMaterial, Shape, Vector3, type BufferGeometry,
} from 'three';
import type { BattleEvent, BattlePlayerState } from '@game/presentation';
import type { BattleDisplaySettings } from '../../scene/battle-render-services';
import { IMPACT_GRAIN, impactCrescent, impactGroundMark, ImpactParticles } from './impact-vfx';

const SCAR_MS = 880;
const GOLD = new Color(0xffedaa);
const GROUND_STRIKE = `
  varying vec2 page;
  uniform float time;
  uniform float alpha;
  ${IMPACT_GRAIN}
  void main() {
    vec2 p = page * 2. - 1.;
    float r = length(p);
    float angle = atan(p.y, p.x);
    float grit = gritNoise(p * 21.);
    float edge = 1. - smoothstep(.74, .98, r + grit * .045);
    float fault = abs(sin(angle * 5. + grit * .65 + r * 2.)) * r;
    float split = (1. - smoothstep(.006, .043, fault)) *
      (1. - smoothstep(.35, .82, r + .13 * sin(angle * 13.)));
    float ring = abs(r - (.12 + .73 * min(1., time / 290.)) + .055 * (grit - .5));
    float wave = (1. - smoothstep(.014, .089, ring)) * (1. - smoothstep(130., 330., time));
    float spark = (1. - smoothstep(20., 138., time)) *
      (1. - smoothstep(.06, .52 + .21 * pow(abs(cos(angle * 4.)), 8.), r));
    vec3 stone = mix(vec3(.38, .29, .21), vec3(.065, .045, .032), split);
    vec3 color = mix(stone, vec3(1., .82, .48), max(wave, spark));
    color = mix(color, vec3(1., .99, .88), max(spark, wave * .67));
    gl_FragColor = vec4(color, edge * alpha * min(.96, .12 + split * .77 + wave * .78 + spark));
  }
`;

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
  private readonly trail = new Mesh(impactCrescent(), new MeshBasicMaterial({
    color: 0xffedaa, side: DoubleSide, transparent: true, depthTest: false, depthWrite: false, forceSinglePass: true,
  }));
  private readonly dust: ImpactParticles;
  private readonly rocks = new InstancedMesh(new IcosahedronGeometry(1), new MeshBasicMaterial({
    vertexColors: true, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
  }), 15);
  private readonly pose = new Object3D();
  private mark?: ReturnType<typeof impactGroundMark>;
  private strikeMaterial?: ShaderMaterial;
  private strikeAge = INACTIVE;
  private strikeRadius = 0;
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
    private readonly quality: () => BattleDisplaySettings['fxQuality'] = () => 'high',
    camera?: Camera,
    private readonly stoneArt?: () => Texture | null,
  ) {
    this.trail.name = 'ironwall-swing';
    this.trail.renderOrder = .78;
    this.rocks.name = 'ironwall-rocks';
    // 平面法線決定各切面明暗。缺少投石貼圖時也能辨識石塊輪廓。
    const normals = this.rocks.geometry.getAttribute('normal');
    const uv = this.rocks.geometry.getAttribute('uv');
    const facets: number[] = [];
    for (let i = 0; i < normals.count; i++) {
      const value = .73 + normals.getY(i) * .38 + normals.getX(i) * .18;
      facets.push(value, value, value);
      // 投石圖的洋紅底與透明邊都在外圈。只取中央岩面，避免切面破洞。
      uv.setXY(i, .29 + .37 * uv.getX(i), .39 + .19 * uv.getY(i));
    }
    this.rocks.geometry.setAttribute('color', new Float32BufferAttribute(facets, 3));
    for (let i = 0; i < this.rocks.count; i++) {
      this.rocks.setColorAt(i, new Color(i % 3 ? 0x947459 : 0x56483f));
    }
    this.rocks.frustumCulled = false;
    this.rocks.renderOrder = .64;
    this.rocks.visible = this.trail.visible = false;
    group.add(this.trail, this.rocks);
    this.dust = new ImpactParticles(group, 'ember', camera);
    this.dust.mist.name = 'ironwall-dust';
    this.dust.mist.material.uniforms['tint']!.value.setRGB(.77, .66, .49);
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
          this.strike(x, y, event.radius);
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
    const strength = opacity * (warning ? .62 : 1);
    const charge = windingUp || this.throwAge < this.throwMs ? .85 : Math.max(0, 1 - this.age / 370) * .72;
    this.steel.forEach((material, i) => {
      material.opacity = strength;
      material.color.setHex(HOLD_COLORS[i]!).lerp(GOLD, charge * (i === 1 ? .24 : reduced ? .36 : .84));
    });
    this.animateStrike(dt, strength, reduced);
    this.trail.visible = false;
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
      this.trail.visible = !reduced;
      this.trail.position.copy(this.hurled.position);
      this.trail.position.y += 25;
      this.trail.rotation.set(0, this.hurled.rotation.y - Math.PI / 2, .85 - portion * 1.56, 'YXZ');
      this.trail.scale.set(54, 67, 59);
      this.trail.material.opacity = strength * (.32 + .43 * Math.sin(portion * Math.PI));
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
    this.trail.visible = this.rocks.visible = this.dust.mist.visible = false;
    this.releaseMark();
    for (const { mesh } of this.fragments) mesh.visible = false;
    for (const fragment of this.fragments) fragment.age = INACTIVE;
  }

  /** 釋放共用幾何及材質，並從場景移除各個實例。 */
  dispose(): void {
    this.clear();
    this.strikeMaterial?.dispose();
    this.dust.dispose();
    this.rocks.dispose();
    for (const mesh of [this.rocks, this.trail]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.held.removeFromParent();
    this.hurled.removeFromParent();
    for (const { mesh } of this.fragments) mesh.removeFromParent();
    for (const geometry of [...this.plates, this.beam, this.shard]) geometry.dispose();
    for (const material of this.steel) material.dispose();
  }

  /** 只在舊盾落地時取樣坡面。新落點覆蓋前次尚未消退的裂痕。 */
  private strike(x: number, y: number, radius: number): void {
    this.releaseMark();
    this.strikeAge = 0;
    this.strikeRadius = radius * 2.16;
    this.mark = impactGroundMark(this.group, this.ground, x, y, this.strikeRadius, 'ember', 0, this.strikeMaterial);
    this.mark.name = 'ironwall-impact';
    if (!this.strikeMaterial) {
      this.strikeMaterial = this.mark.material;
      this.strikeMaterial.fragmentShader = GROUND_STRIKE;
    }
  }

  /** 用落點時間驅動閃光、震波及塵土。減少動態時只留下靜態裂紋。 */
  private animateStrike(dt: number, strength: number, reduced: boolean): void {
    if (!this.mark) return;
    const age = this.strikeAge;
    if (age >= SCAR_MS) {
      this.releaseMark();
      return;
    }
    const { position: { x, z }, material } = this.mark;
    material.uniforms['time']!.value = reduced ? 350 : age;
    material.uniforms['alpha']!.value = strength * Math.min(1, (SCAR_MS - age) / 320);
    const quality = this.quality();
    this.dust.mist.count = quality === 'low' ? 3 : quality === 'mid' ? 6 : 9;
    this.dust.update(x, z, this.ground, this.strikeRadius, 1, reduced ? 1 : age / 610, strength * .83, reduced);
    this.rocks.visible = !reduced && age < 490;
    if (this.rocks.visible) {
      this.rocks.count = quality === 'low' ? 5 : quality === 'mid' ? 9 : 15;
      this.scatterRocks(x, z, age / 490, strength);
    }
    this.strikeAge += dt;
  }

  /** 同批稜角碎石沿不同拋物線翻滾。借用的投石貼圖由素材庫釋放。 */
  private scatterRocks(x: number, y: number, t: number, strength: number): void {
    const { material } = this.rocks;
    if (!material.map && this.stoneArt) {
      material.map = this.stoneArt();
      if (material.map) material.needsUpdate = true;
    }
    material.opacity = strength * Math.min(1, (1 - t) * 4);
    for (let i = 0; i < this.rocks.count; i++) {
      const seed = (i * 7 + 4) % 17 / 17;
      const angle = i * 2.4;
      const reach = this.strikeRadius * (.08 + (.48 + seed * .49) * t);
      const px = x + Math.sin(angle) * reach, py = y + Math.cos(angle) * reach;
      const size = 3 + 9 * seed ** 2;
      this.pose.position.set(px, this.ground(px, py) + size + (135 + seed * 163) * t * (1 - t), py);
      this.pose.rotation.set(angle + t * 6, t * (i % 2 ? -8 : 8), angle);
      this.pose.scale.set(size * (1.32 + seed * .55), size * (.54 + seed), size * .77);
      this.pose.updateMatrix();
      this.rocks.setMatrixAt(i, this.pose.matrix);
    }
    this.rocks.instanceMatrix.needsUpdate = true;
  }

  /** 釋放本次接觸專用的地形網格，保留碎石與塵土批次供下次使用。 */
  private releaseMark(): void {
    this.rocks.visible = this.dust.mist.visible = false;
    if (!this.mark) return;
    this.mark.removeFromParent();
    this.mark.geometry.dispose();
    this.mark = undefined;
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
