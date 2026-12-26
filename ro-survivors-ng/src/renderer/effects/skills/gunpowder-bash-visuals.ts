import {
  Color, DodecahedronGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, PlaneGeometry,
  ShaderMaterial, InstancedMesh, Object3D, type Camera, type BufferGeometry, type Texture,
} from 'three';
import type { BattleDisplaySettings } from '../../scene/battle-render-services';
import { impactCrescent, impactGroundMark, ImpactParticles, IMPACT_GRAIN, type ImpactGround } from './impact-vfx';

const BURST_MS = 1_440;
const IGNITION_MS = 350;
const MAX_BURSTS = 4;
const MAX_IGNITIONS = 48;

const VERTEX = `
  varying vec2 page;
  void main() {
    page=uv;
    vec4 point=vec4(position,1.);
    #ifdef USE_INSTANCING
      point=instanceMatrix*point;
    #endif
    gl_Position=projectionMatrix*modelViewMatrix*point;
  }
`;

// 兩層流動雜訊疊加形變，改寫自 00GameDevs runtime/animeFlame.js 的 shapeAt。授權見專案 MIT 聲明。
const FLAME = `
  varying vec2 page;
  uniform float age;
  uniform float opacity;
  uniform bool reduced;
  uniform bool pocket;
  uniform bool hasFireArt;
  uniform sampler2D fireArt;
  ${IMPACT_GRAIN}
  void main() {
    vec2 p=vec2((page.x*2.-1.)*1.65,page.y);
    float t=reduced?122.:age;
    vec2 sampleAt=vec2(p.x*2.35,p.y*4.4-t*.009);
    float low=gritNoise(sampleAt);
    float high=gritNoise(sampleAt*2.31+vec2(3.1,-t*.0017));
    vec2 brush=vec2(.5+p.x*.24+low*.07,.10+p.y*.78-high*.07);
    vec3 painted=hasFireArt?texture2D(fireArt,clamp(brush,.035,.965)).rgb:vec3(.68,.49,.28);
    float pigment=dot(painted,vec3(.40,.47,.13));
    float reed=.52*low+.29*high+.19*pigment;
    float swish=(low-.5)*(.21+p.y*.55)+.11*sin(p.y*9.-t*.011);
    float width=(.28+.70*pow(max(0.,1.-p.y),.92))*(.62+.59*reed);
    float taper=1.-smoothstep(.62,1.,p.y);
    float erosion=smoothstep(pocket?113.:186.,pocket?340.:552.,age);
    float softness=width*taper-abs(p.x+swish)*(.84+.26*p.y)
      - erosion * (.20+.68*reed+.14*p.y);
    float edge=smoothstep(-.09,.12,softness);
    float ignition=smoothstep(pocket?3.:27.,pocket?66.:115.,age);
    float foot=smoothstep(.004,.085,page.y);
    float outer=1.-smoothstep(.74,.96,abs(page.x*2.-1.));
    float fade=1.-smoothstep(.70,1.,erosion);
    float core=smoothstep(.14,.60,softness+reed*.074) * (1.-p.y*.50);
    float plume=clamp(core*.97+(reed-.28)*.47,0.,1.);
    // 怒爆 tex_bigbang 的濃淡只染在火舌內；火舌外緣仍由連續侵蝕決定。
    vec3 soot=mix(vec3(.25,.12,.085),vec3(.49,.19,.086),pigment);
    vec3 amber=mix(vec3(.75,.34,.11),vec3(.97,.65,.26),pigment);
    vec3 color=mix(soot,amber,smoothstep(.15,.63,plume));
    color=mix(color,vec3(.98,.89,.64),smoothstep(.52,.91,plume));
    gl_FragColor=vec4(color,opacity*edge*outer*foot*ignition*fade*(reduced?.58:.94));
  }
`;

const SWEEP = `
  varying vec2 page;
  uniform float age;
  uniform float opacity;
  uniform bool ready;
  ${IMPACT_GRAIN}
  void main() {
    float edge=pow(page.y,3.4);
    float tears=gritNoise(vec2(page.x*23.,page.y*3.));
    float point=1.-smoothstep(.34,.5,abs(page.x-.5)+(1.-page.y)*.12);
    float smear=smoothstep(.12,.43,page.y+tears*.41);
    vec3 hot=mix(vec3(.36,.09,.03),vec3(1.,.48,.17),smear);
    hot=mix(hot,vec3(1.,.96,.73),edge*(ready?.55:1.));
    gl_FragColor=vec4(hot,opacity*point*smear*(.52+edge*.48));
  }
`;

/** 實際接觸後顯示兩層材料、火舌和懸浮碎屑。 */
interface Burst {
  readonly group: Group;
  readonly mark: ReturnType<typeof impactGroundMark>;
  readonly flames: readonly InstancedMesh<PlaneGeometry, ShaderMaterial>[];
  readonly rocks: InstancedMesh<DodecahedronGeometry, MeshBasicMaterial>;
  readonly particles: ImpactParticles;
  readonly sweep: Mesh<BufferGeometry, ShaderMaterial>;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly direction: number;
  age: number;
}

/** 火藥狂擊預備訊號來自現有近戰時間軸，接觸和個別點燃只讀真正的命中事件。 */
export class GunpowderBashVisuals {
  private readonly bursts: Burst[] = [];
  private readonly ignitions: { mesh: Mesh<PlaneGeometry, ShaderMaterial>; age: number }[] = [];
  private readonly reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  private readonly pose = new Object3D();
  private preview?: { mesh: Mesh<BufferGeometry, ShaderMaterial>; age: number; duration: number };

  /** 借用地形、畫質與相機。每輪特效離場後各自釋放 GPU 資源。 */
  constructor(
    private readonly group: Group, private readonly ground: ImpactGround,
    private readonly quality: () => BattleDisplaySettings['fxQuality'], private readonly camera?: Camera,
    private readonly fireArt?: () => Texture | null,
  ) {}

  /** 只在已排入近戰接觸行程時顯示抬手的熾熱邊緣。接觸前會自然失效。 */
  ready(x: number, y: number, targetX: number, targetY: number, duration: number): void {
    this.clearReady();
    const mesh = this.sweep(this.group, x, y, targetX, targetY, true);
    this.preview = { mesh, age: 0, duration };
  }

  /** 以紙娃娃出手和實際落點的方向建立砸擊、爆燃及地面焦痕。 */
  add(x: number, y: number, radius: number, fromX = x - 36, fromY = y): void {
    this.clearReady();
    if (this.bursts.length === MAX_BURSTS) this.releaseBurst(this.bursts.shift()!);
    const group = new Group();
    group.name = 'gunpowder-bash-v3';
    const mark = impactGroundMark(group, this.ground, x, y, radius * 1.52, 'ember');
    mark.name = 'gunpowder-bash';
    const particles = new ImpactParticles(group, 'ember', this.camera);
    const flames = [0.34, 0.81].map(order => {
      const bank = new InstancedMesh(new PlaneGeometry(1, 1), this.material(FLAME), 11);
      bank.renderOrder = order;
      bank.frustumCulled = false;
      group.add(bank);
      return bank;
    });
    const rocks = this.createRocks(group);
    const sweep = this.sweep(group, fromX, fromY, x, y, false);
    this.group.add(group);
    this.bursts.push({ group, mark, flames, rocks, sweep, particles, x, y, radius, direction: Math.atan2(y - fromY, x - fromX), age: 0 });
  }

  /** 在每個確實受到火傷的敵人身上短暫顯示一束火舌。 */
  ignite(x: number, y: number, radius: number): void {
    if (this.ignitions.length === MAX_IGNITIONS) this.releaseMesh(this.ignitions.shift()!.mesh);
    const height = Math.max(53, Math.min(82, radius * 3.1));
    const mesh = new Mesh(new PlaneGeometry(height * .82, height), this.material(FLAME, true));
    mesh.name = 'gunpowder-bash-ignite';
    mesh.position.set(x, this.ground(x, y) + height * .53, y);
    mesh.renderOrder = .52;
    this.group.add(mesh);
    this.ignitions.push({ mesh, age: 0 });
  }

  /** 暫停時沿用場景的視覺時鐘。減少動態保留收斂後的輪廓。 */
  update(dtMs: number, opacity: number): void {
    const reduced = this.reducedMotion?.matches ?? false;
    if (this.preview) {
      const cue = this.preview;
      const fraction = Math.min(1, cue.age / Math.max(1, cue.duration));
      cue.mesh.material.uniforms['opacity']!.value = opacity * (.23 + fraction * .41);
      cue.mesh.visible = !reduced;
      cue.age += dtMs;
      if (cue.age > cue.duration + 55) this.clearReady();
    }
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const burst = this.bursts[i]!;
      if (burst.age >= BURST_MS) {
        this.releaseBurst(burst);
        this.bursts.splice(i, 1);
        continue;
      }
      this.animate(burst, opacity, reduced);
      burst.age += dtMs;
    }
    for (let i = this.ignitions.length - 1; i >= 0; i--) {
      const ignition = this.ignitions[i]!;
      if (ignition.age >= IGNITION_MS) {
        this.releaseMesh(ignition.mesh);
        this.ignitions.splice(i, 1);
        continue;
      }
      if (this.camera) ignition.mesh.quaternion.copy(this.camera.quaternion);
      this.setFlame(ignition.mesh.material, ignition.age, opacity * .76, reduced);
      ignition.age += dtMs;
    }
  }

  /** 先呈現短白刃與砸裂，再升起火舌，最後讓煙與焦痕留在接觸區。 */
  private animate(burst: Burst, strength: number, reduced: boolean): void {
    const { age, x, y, radius, direction, mark, sweep, flames, rocks, particles } = burst;
    mark.material.uniforms['time']!.value = age / 850;
    mark.material.uniforms['alpha']!.value = strength * Math.min(1, (BURST_MS - age) / 280);
    sweep.visible = age < 145;
    sweep.material.uniforms['opacity']!.value = strength * (reduced ? .53 : .98) * Math.max(0, 1 - age / 145);
    const visualTime = reduced ? 164 : age;
    const wave = Math.min(1, visualTime / 240);
    const quality = this.quality();
    const rearAngle = this.camera ? Math.atan2(y - this.camera.position.z, x - this.camera.position.x) : direction;
    for (const [layer, bank] of flames.entries()) {
      bank.visible = age < 550;
      this.setFlame(bank.material, age + (layer ? -21 : 0), strength * (layer ? .91 : 1), reduced);
      bank.count = quality === 'low' ? 5 : quality === 'mid' ? 8 : 11;
      if (!bank.visible) continue;
      for (let i = 0; i < bank.count; i++) {
        const seed = ((i * 49 + 7 + layer * 31) % 83) / 83;
        const angle = rearAngle + i * 2.39996 + layer * .69;
        const distance = radius * (.20 + seed * .68) * (.52 + wave * .48);
        const depth = radius * (layer ? -.37 : .36);
        const px = x + Math.cos(angle) * distance + Math.cos(rearAngle) * depth;
        const py = y + Math.sin(angle) * distance + Math.sin(rearAngle) * depth;
        const height = ((layer ? 43 : 76) + (layer ? 76 : 129) * seed) * (1.09 - wave * .27);
        this.pose.position.set(px, this.ground(px, py) + height * .49, py);
        if (this.camera) this.pose.quaternion.copy(this.camera.quaternion);
        this.pose.rotateY(layer ? -.43 : .53);
        this.pose.rotateZ((seed - .5) * .51);
        this.pose.scale.set(height * (.83 + seed * .42), height, 1);
        this.pose.updateMatrix();
        bank.setMatrixAt(i, this.pose.matrix);
      }
      bank.instanceMatrix.needsUpdate = true;
    }
    this.animateRocks(rocks, x, y, radius, age, strength, reduced);
    particles.update(x, y, this.ground, radius, (age - 68) / 582, age / 819, strength, reduced, direction);
  }

  /** 翻起的地磚用單一批次。各個石面保留燒痕和受光的碎緣。 */
  private createRocks(group: Group): Burst['rocks'] {
    const geometry = new DodecahedronGeometry(1);
    const colors: number[] = [];
    const palette = [0x32271f, 0x4b3b28, 0x806348, 0x61442c, 0xba9471];
    for (let i = 0; i < geometry.attributes['position']!.count; i++) {
      const color = new Color(palette[Math.floor(i / 3) % palette.length]!);
      colors.push(color.r, color.g, color.b);
    }
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    const rocks = new InstancedMesh(geometry, new MeshBasicMaterial({
      vertexColors: true, transparent: true, depthTest: false, depthWrite: false,
    }), 12);
    rocks.renderOrder = .55;
    rocks.frustumCulled = false;
    group.add(rocks);
    return rocks;
  }

  /** 石塊先隨裂縫翻起，落地後短暫留在地面並淡出。 */
  private animateRocks(rocks: Burst['rocks'], x: number, y: number, radius: number, age: number,
    strength: number, reduced: boolean): void {
    rocks.visible = age < 620;
    if (!rocks.visible) return;
    const t = reduced ? .71 : Math.min(1, age / 530);
    rocks.material.opacity = strength * (reduced ? .58 : .98) * Math.min(1, (618 - age) / 210);
    for (let i = 0; i < rocks.count; i++) {
      const seed = ((i * 43 + 13) % 79) / 79;
      const angle = i * 2.39996 + .18;
      const range = radius * (.18 + seed * .34 + (1 - (1 - t) ** 2) * .69);
      const px = x + range * Math.cos(angle), py = y + range * Math.sin(angle);
      const lift = Math.max(0, (344 + seed * 135) * t * (.68 - t));
      this.pose.position.set(px, this.ground(px, py) + lift + 4 + seed * 11, py);
      this.pose.rotation.set(angle + t * (2 + seed * 4), t * 3.1, angle);
      this.pose.scale.set(7 + seed * 13, 3 + seed * 10, 4 + seed * 12);
      this.pose.updateMatrix();
      rocks.setMatrixAt(i, this.pose.matrix);
    }
    rocks.instanceMatrix.needsUpdate = true;
  }

  /** 建造含厚內緣的短弧。弧的基準為實際出手方向，與接觸點相交。 */
  private sweep(parent: Group, x: number, y: number, aimX: number, aimY: number, ready: boolean): Mesh<BufferGeometry, ShaderMaterial> {
    const mesh = new Mesh(impactCrescent(), this.material(SWEEP, false, ready));
    const length = Math.max(46, Math.min(137, Math.hypot(aimX - x, aimY - y)));
    mesh.name = 'gunpowder-bash-sweep';
    mesh.position.set(x, this.ground(x, y) + 53, y);
    mesh.rotation.y = -Math.atan2(aimY - y, aimX - x);
    mesh.scale.setScalar(length * (ready ? .88 : 1.12));
    mesh.renderOrder = .62;
    parent.add(mesh);
    return mesh;
  }

  /** 同一套深度與排序保留角色以及頭目警示的優先權。 */
  private material(fragmentShader: string, pocket = false, ready = false): ShaderMaterial {
    const art = fragmentShader === FLAME ? this.fireArt?.() : null;
    return new ShaderMaterial({
      vertexShader: VERTEX, fragmentShader, side: DoubleSide, transparent: true, depthTest: false,
      depthWrite: false, forceSinglePass: true,
      uniforms: { opacity: { value: 0 }, age: { value: 0 }, reduced: { value: false },
        pocket: { value: pocket }, ready: { value: ready }, fireArt: { value: art ?? null }, hasFireArt: { value: Boolean(art) } },
    });
  }

  /** 更新火焰時鐘與全場特效強度。 */
  private setFlame(material: ShaderMaterial, age: number, opacity: number, reduced: boolean): void {
    material.uniforms['age']!.value = age;
    material.uniforms['opacity']!.value = opacity;
    material.uniforms['reduced']!.value = reduced;
  }

  /** 提前切換或逾時時移除預兆，避免在落點疊兩次。 */
  private clearReady(): void {
    if (this.preview) this.releaseMesh(this.preview.mesh);
    this.preview = undefined;
  }

  /** 釋放單獨掛載的透明網格。 */
  private releaseMesh(mesh: Mesh<BufferGeometry, ShaderMaterial>): void {
    mesh.removeFromParent();
    mesh.geometry.dispose();
    mesh.material.dispose();
  }

  /** 釋放已結束的整組爆燃與批次緩衝。 */
  private releaseBurst(burst: Burst): void {
    burst.group.removeFromParent();
    burst.particles.dispose();
    this.releaseMesh(burst.mark);
    this.releaseMesh(burst.sweep);
    for (const bank of burst.flames) {
      this.releaseMesh(bank);
      bank.dispose();
    }
    burst.rocks.removeFromParent();
    burst.rocks.geometry.dispose();
    burst.rocks.material.dispose();
    burst.rocks.dispose();
  }

  /** 場景退役時取消預兆並釋放所有尚未結束的資源。 */
  dispose(): void {
    this.clearReady();
    for (const burst of this.bursts) this.releaseBurst(burst);
    for (const ignition of this.ignitions) this.releaseMesh(ignition.mesh);
    this.bursts.length = this.ignitions.length = 0;
  }
}
