import {
  BoxGeometry, Color, DoubleSide, Float32BufferAttribute, IcosahedronGeometry, InstancedMesh, Object3D,
  type Camera, PlaneGeometry, ShaderMaterial, type Texture, ExtrudeGeometry, Group, MathUtils, Mesh, MeshBasicMaterial, Shape, Vector3, type BufferGeometry,
} from 'three';
import type { BattleEvent, BattlePlayerState } from '@game/presentation';
import type { BattleDisplaySettings } from '../../scene/battle-render-services';
import { IMPACT_GRAIN, impactCrescent, impactGroundMark, ImpactParticles } from './impact-vfx';

const SCAR_MS = 880;
const GOLD = new Color(0xffedaa);
const FLASH_MS = 340;
// 遊戲以 240 搜尋反擊目標。落槌事件的 radius 只描述接觸點，不能代替作用半徑。
const IMPACT_LIMIT = 240;
const WAVE_MS = 350;
const FLASH = `
  varying vec2 page;
  uniform float alpha;
  void main() {
    vec2 p = vec2(abs(page.x * 2. - 1.), page.y);
    // 兩道斜向光柱包住浮字，短側翼沿落點向左右延展。
    float h = p.y - .16;
    float fork = abs(p.x - 1.04 * h - .13);
    float lance = 1. - smoothstep(.028, .16, fork + max(h, 0.) * .084);
    float side = 1. - smoothstep(.015, .13, abs(h - .20 * p.x) + p.x * .109);
    float core = 1. - smoothstep(.03, .32, length(vec2(p.x * .86, h)));
    float plume = lance * (1. - smoothstep(.43, .88, h));
    float wing = side * (1. - smoothstep(.29, 1., p.x));
    float glow = max(core, max(plume, wing));
    float rim = smoothstep(.01, .13, p.y) * (1. - smoothstep(.78, .99, max(p.x, p.y)));
    vec3 tint = mix(vec3(1., .58, .15), vec3(1., 1., .97), smoothstep(.12, .67, glow));
    gl_FragColor = vec4(tint, alpha * rim * smoothstep(.02, .64, glow));
  }
`;
const GROUND_STRIKE = `
  varying vec2 page;
  uniform float time;
  uniform float waveRadius;
  uniform float waveAlpha;
  uniform float alpha;
  ${IMPACT_GRAIN}
  void main() {
    vec2 p = page * 2. - 1.;
    float r = length(p);
    float angle = atan(p.y, p.x);
    float grit = gritNoise(p * 21.);
    float edge = 1. - smoothstep(.74, .98, r + grit * .045);
    float fault = abs(sin(angle * 5. + grit * .65 + r * 2.)) * r;
    float split = (1. - smoothstep(.009, .054, fault)) *
      (1. - smoothstep(.35, .82, r + .13 * sin(angle * 13.)));
    // 外緣停在作用範圍內。波峰後方留一圈暗土，讓亮環在淺色石地仍有輪廓。
    float behind = waveRadius - r;
    float border = smoothstep(.0, .022, behind);
    float crest = behind + (grit - .5) * .022;
    float wave = border * (1. - smoothstep(.069, .139, crest)) * waveAlpha;
    float raisedDust = border * (1. - smoothstep(.145, .245, crest)) * waveAlpha;
    float spark = (1. - smoothstep(52., 189., time)) *
      (1. - smoothstep(.06, .52 + .21 * pow(abs(cos(angle * 4.)), 8.), r));
    vec3 stone = mix(vec3(.38, .29, .21), vec3(.065, .045, .032), split);
    stone = mix(stone, vec3(.23, .14, .07), raisedDust * .69);
    vec3 color = mix(stone, vec3(1., .81, .43), max(wave, spark));
    color = mix(color, vec3(1., .99, .88), max(spark, wave * .67));
    float coverage = edge * (.10 + split * .77 + spark) + wave * .95 + raisedDust * .65;
    gl_FragColor = vec4(color, alpha * min(.96, coverage));
  }
`;

/** 碎片可散落在盾邊，也可飛向已結算的命中座標。 */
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
const HOLD_COLORS = [0x7995ae, 0x514333, 0xf2bd55, 0xfff5ce];
const FRAGMENT_COUNT = 18;

/** 建立上寬下尖的盾胚。盾面沿斜向壓出金屬亮帶，側邊保留厚度。 */
function plate(width: number, height: number, depth: number): ExtrudeGeometry {
  const shape = new Shape();
  shape.moveTo(0, 0);
  for (const [x, y] of [[.37, .25], [.5, .53], [.5, .89], [.22, .94], [0, 1],
    [-.22, .94], [-.5, .89], [-.5, .53], [-.37, .25]] as const) {
    shape.lineTo(x * width, y * height);
  }
  shape.closePath();
  const geometry = new ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSegments: 1, bevelSize: 2, bevelThickness: 2 });
  const points = geometry.getAttribute('position');
  const colors: number[] = [];
  for (let i = 0; i < points.count; i++) {
    const band = points.getY(i) / height + points.getX(i) / width * .56;
    const shine = .48 + 1.38 * Math.exp(-(((band - .71) * 5) ** 2));
    colors.push(shine, shine, shine);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}

/** 將位置與方向保留在世界座標。盾尖依地勢擺位，頭目預警可蓋住特效。 */
export class IronwallBashVisuals {
  private readonly plates = [plate(86, 101, 15), plate(72, 85, 2)];
  private readonly beam = new BoxGeometry(1, 1, 1);
  private readonly rubble = [0x684e3d, 0x997961, 0xc3a789].map(color => new MeshBasicMaterial({
    color, vertexColors: true, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
  }));
  private readonly steel = HOLD_COLORS.map(color => new MeshBasicMaterial({
    color, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
  }));
  private readonly landedSteel = this.steel.map(material => material.clone());
  private readonly flash = new Mesh(new PlaneGeometry(1, 1).translate(0, .34, 0), new ShaderMaterial({
    vertexShader: `varying vec2 page;
      void main() { page = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: FLASH, transparent: true, depthTest: false, depthWrite: false,
    uniforms: { alpha: { value: 1 } },
  }));
  private readonly trail = new Mesh(impactCrescent(), new MeshBasicMaterial({
    color: 0xffedaa, side: DoubleSide, transparent: true, depthTest: false, depthWrite: false, forceSinglePass: true,
  }));
  private readonly dust: ImpactParticles;
  private readonly rocks = new InstancedMesh(new IcosahedronGeometry(1), new MeshBasicMaterial({
    vertexColors: true, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
  }), 21);
  private readonly pose = new Object3D();
  private mark?: ReturnType<typeof impactGroundMark>;
  private strikeMaterial?: ShaderMaterial;
  private strikeAge = INACTIVE;
  private readonly held: Group;
  private readonly hurled: Group;
  private readonly landed: Group;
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

  /** 預先配置持盾、投盾、落地盾及碎片池。未使用的模型保持隱藏。 */
  constructor(
    private readonly group: Group,
    private readonly ground: (x: number, y: number) => number,
    private readonly quality: () => BattleDisplaySettings['fxQuality'] = () => 'high',
    private readonly camera?: Camera,
    private readonly stoneArt?: () => Texture | null,
  ) {
    this.flash.name = 'ironwall-flash';
    this.flash.visible = false;
    this.flash.renderOrder = .79;
    group.add(this.flash);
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
    for (const bank of [this.steel, this.landedSteel]) {
      bank[0]!.vertexColors = bank[2]!.vertexColors = true;
    }
    this.landed = this.buildWall('ironwall-landed', this.landedSteel);
    this.held = this.buildWall('ironwall-held');
    this.hurled = this.buildWall('ironwall-hurled');
    this.fragments = Array.from({ length: FRAGMENT_COUNT }, (_, i) => {
      const mesh = new Mesh(this.rocks.geometry, this.rubble[i % 3]!);
      mesh.visible = false;
      mesh.renderOrder = 2;
      mesh.name = 'ironwall-fragment';
      group.add(mesh);
      return { mesh, from: new Vector3(), to: new Vector3(), age: INACTIVE, life: 0, travel: 1, spin: 0, height: 0 };
    });
  }

  /** 區分立盾、整盾撞地及反擊。岩塊的落點採用受傷目標的座標。 */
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
          this.strike(x, y);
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

  /** 盾尖跟隨角色。橫向移動會調整朝向，靜止時保留最近一次落槌方向。 */
  update(player: Pick<BattlePlayerState, 'x' | 'y' | 'facingX' | 'facingY' | 'moving' | 'ironwallShield' | 'dead'>,
    dt: number, opacity: number, reduced: boolean, windingUp = false, warning = false): void {
    const strength = opacity * (warning ? .62 : 1);
    const charge = windingUp || this.throwAge < this.throwMs ? .85 : Math.max(0, 1 - this.age / 370) * .72;
    this.steel.forEach((material, i) => {
      material.opacity = strength;
      material.color.setHex(HOLD_COLORS[i]!).lerp(GOLD, charge * (i === 1 ? .24 : reduced ? .36 : .84));
    });
    for (const material of this.rubble) material.opacity = strength;
    this.animateStrike(dt, strength, reduced);
    this.trail.visible = false;
    const flying = this.throwAge < this.throwMs;
    this.held.visible = !!player.ironwallShield && !player.dead && !flying && (!windingUp || this.held.visible);
    if (this.held.visible) {
      if (!this.aimLocked || player.moving) this.aim = Math.atan2(player.facingX, player.facingY);
      this.front(this.held.position, player.x, player.y, this.aim);
      this.faceShield(this.held, this.aim);
      const progress = reduced ? 1 : Math.min(1, this.age / RISE_MS);
      this.held.scale.y = 0.14 + 0.86 * (1 - (1 - progress) ** 3);
      this.age += dt;
    }
    this.hurled.visible = flying && !player.dead;
    if (this.hurled.visible) {
      const portion = reduced ? 1 : MathUtils.clamp(this.throwAge / this.throwMs, 0, 1);
      this.hurled.position.lerpVectors(this.throwFrom, this.throwTo, portion);
      this.hurled.position.y += (1 - portion ** 3) * 249;
      this.faceShield(this.hurled, this.aim);
      this.hurled.scale.setScalar(1.5);
      this.trail.visible = !reduced;
      this.trail.position.copy(this.hurled.position);
      this.trail.position.y += 65;
      this.trail.rotation.set(0, this.hurled.rotation.y - Math.PI / 2, .85 - portion * 1.56, 'YXZ');
      this.trail.scale.set(87, 111, 96);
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
      const size = (7 + Math.abs(Math.sin(fragment.spin)) * 6) * Math.min(1, .06 * (fragment.life - fragment.age));
      fragment.mesh.scale.set(size * 1.24, size * .81, size);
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
    for (const mesh of [this.rocks, this.trail, this.flash]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.held.removeFromParent();
    this.hurled.removeFromParent();
    this.landed.removeFromParent();
    for (const { mesh } of this.fragments) mesh.removeFromParent();
    for (const geometry of [...this.plates, this.beam]) geometry.dispose();
    for (const material of [...this.steel, ...this.landedSteel, ...this.rubble]) material.dispose();
  }

  /** 只在舊盾落地時取樣坡面。新落點覆蓋前次尚未消退的裂痕。 */
  private strike(x: number, y: number): void {
    this.releaseMark();
    this.strikeAge = 0;
    this.landed.position.set(x, this.ground(x, y) + 2, y);
    this.landed.scale.setScalar(1.5);
    this.flash.position.copy(this.landed.position);
    this.mark = impactGroundMark(this.group, this.ground, x, y, IMPACT_LIMIT, 'ember', 0, this.strikeMaterial);
    this.mark.name = 'ironwall-impact';
    if (!this.strikeMaterial) {
      this.strikeMaterial = this.mark.material;
      this.strikeMaterial.fragmentShader = GROUND_STRIKE;
      this.strikeMaterial.uniforms['waveRadius'] = { value: 0 };
      this.strikeMaterial.uniforms['waveAlpha'] = { value: 1 };
    }
  }

  /** 用落點時間驅動閃光、震波及塵土。減少動態時保留靜態白閃與裂紋。 */
  private animateStrike(dt: number, strength: number, reduced: boolean): void {
    if (!this.mark) return;
    const age = this.strikeAge;
    if (age >= SCAR_MS) {
      this.releaseMark();
      return;
    }
    const { position: { x, z }, material } = this.mark;
    this.landed.visible = age < 370;
    this.faceShield(this.landed, this.aim);
    for (const metal of this.landedSteel) metal.opacity = strength * MathUtils.clamp((370 - age) / 220, 0, 1);
    this.flash.visible = age < FLASH_MS;
    if (this.flash.visible) {
      this.flash.material.uniforms['alpha']!.value = strength * (1 - MathUtils.smoothstep(age, 42, FLASH_MS)) ** 2;
      if (this.camera) this.flash.quaternion.copy(this.camera.quaternion);
      // 直向視窗以投影高度決定光柱尺寸，避免遠鏡頭下被固定像素的暴擊星芒蓋住。
      const projection = this.camera?.projectionMatrix.elements;
      const depth = this.camera ? -this.pose.position.copy(this.flash.position).applyMatrix4(this.camera.matrixWorldInverse).z : 0;
      const span = projection ? 2 * depth / projection[5]! : 0;
      const scale = span > 0 ? Math.min(span * .36, Math.max(255, span * .296)) : 255;
      this.flash.scale.set(scale, scale * .94, 1);
    }
    const wave = reduced ? 1 : Math.min(1, age / WAVE_MS);
    material.uniforms['time']!.value = reduced ? WAVE_MS : age;
    material.uniforms['waveRadius']!.value = wave;
    material.uniforms['waveAlpha']!.value = 1 - MathUtils.smoothstep(age, WAVE_MS, 515);
    material.uniforms['alpha']!.value = strength * Math.min(1, (SCAR_MS - age) / 320);
    const quality = this.quality();
    this.dust.mist.count = quality === 'low' ? 3 : quality === 'mid' ? 9 : 13;
    this.dust.mist.visible = !reduced && age < 720;
    if (this.dust.mist.visible) this.rollDust(x, z, wave, age, strength);
    this.rocks.visible = !reduced && age < 630;
    if (this.rocks.visible) {
      this.rocks.count = quality === 'low' ? 5 : quality === 'mid' ? 13 : 21;
      this.scatterRocks(x, z, age / 630, strength);
    }
    this.strikeAge += dt;
  }

  /** 波峰捲起低矮塵浪，後方保留較高的塵柱。兩種輪廓共用同一批次。 */
  private rollDust(x: number, y: number, wave: number, age: number, strength: number): void {
    const mist = this.dust.mist;
    const t = age / 720;
    mist.material.uniforms['alpha']!.value = strength * 1.33 * Math.sin(Math.PI * t);
    for (let i = 0; i < mist.count; i++) {
      const plume = i % 2 === 1;
      const seed = ((i * 61 + 23) % 127) / 127;
      const angle = i * 2.4;
      const reach = IMPACT_LIMIT * wave * (plume ? .46 + seed * .27 : .86 + seed * .08);
      const px = x + Math.sin(angle) * reach, py = y + Math.cos(angle) * reach;
      const lift = plume ? (195 + i % 3 * 65) * Math.min(1, age / 245) + t * 90 :
        14 + Math.sin(Math.PI * t) * (23 + 31 * seed);
      this.pose.position.set(px, this.ground(px, py) + lift, py);
      if (this.camera) this.pose.quaternion.copy(this.camera.quaternion);
      else this.pose.quaternion.identity();
      this.pose.rotateZ(plume ? (seed - .5) * .49 : Math.sin(i + wave * Math.PI) * .48);
      const size = 51 + 39 * seed + 63 * t;
      this.pose.scale.set(size * (plume ? 1.15 : 1.55), size * (plume ? 2.9 : .94), 1);
      this.pose.updateMatrix();
      mist.setMatrixAt(i, this.pose.matrix);
    }
    mist.instanceMatrix.needsUpdate = true;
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
      const reach = IMPACT_LIMIT * (.08 + (.48 + seed * .49) * t);
      const px = x + Math.sin(angle) * reach, py = y + Math.cos(angle) * reach;
      const size = 5 + 13 * seed ** 2;
      this.pose.position.set(px, this.ground(px, py) + size + (450 + seed * 730) * t * (1 - t), py);
      this.pose.rotation.set(angle + t * 6, t * (i % 2 ? -8 : 8), angle);
      this.pose.scale.set(size * (1.32 + seed * .55), size * (.54 + seed), size * .77);
      this.pose.updateMatrix();
      this.rocks.setMatrixAt(i, this.pose.matrix);
    }
    this.rocks.instanceMatrix.needsUpdate = true;
  }

  /** 釋放本次接觸專用的地形網格，保留碎石與塵土批次供下次使用。 */
  private releaseMark(): void {
    this.flash.visible = this.landed.visible = this.rocks.visible = this.dust.mist.visible = false;
    if (!this.mark) return;
    this.mark.removeFromParent();
    this.mark.geometry.dispose();
    this.mark = undefined;
  }

  /** 盾面略向鏡頭傾斜，側向攻擊也保留十字徽記和厚實金邊。 */
  private faceShield(wall: Group, angle: number): void {
    const yaw = this.camera ? Math.atan2(this.camera.position.x - wall.position.x, this.camera.position.z - wall.position.z) : 0;
    wall.rotation.set(-.48, yaw + Math.sin(angle - yaw) * .46, 0, 'YXZ');
  }

  /** 共用盾胚、鑲邊和十字徽記。落地盾另用一組材質，淡出不影響新盾。 */
  private buildWall(name: string, bank = this.steel): Group {
    const wall = new Group();
    wall.name = name;
    wall.visible = false;
    // 騎士紙娃娃從第 3 層開始繪製。整面盾含徽記保持在其下，淡出前也不遮住角色。
    const rim = new Group();
    const shell = new Mesh(this.plates[0]!, [bank[2]!, bank[1]!]);
    shell.renderOrder = 1;
    rim.add(shell);
    const face = new Mesh(this.plates[1]!, [bank[0]!, bank[1]!]);
    face.position.set(0, 9, 18);
    face.renderOrder = 1.1;
    const emblem = new Group();
    for (const [width, height, y] of [[12, 66, 54], [52, 12, 65]] as const) {
      const bar = new Mesh(this.beam, bank[3]!);
      bar.scale.set(width, height, 5);
      bar.position.set(0, y, 24);
      bar.renderOrder = 1.2;
      emblem.add(bar);
    }
    wall.add(rim, face, emblem);
    this.group.add(wall);
    return wall;
  }

  /** 把盾尖放在角色前方，取地形高度以免切穿地表。 */
  private front(point: Vector3, x: number, y: number, angle: number): void {
    const px = x + Math.sin(angle) * WALL_OFFSET;
    const py = y + Math.cos(angle) * WALL_OFFSET;
    point.set(px, this.ground(px, py) + 1, py);
  }

  /** 重用一塊最早的岩塊。定位只在觸發時讀地形。 */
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
