import {
  DoubleSide, Group, Mesh, PlaneGeometry, ShaderMaterial, InstancedMesh, Object3D, type Camera, type BufferGeometry,
} from 'three';
import type { BattleDisplaySettings } from '../../scene/battle-render-services';
import { impactCrescent, impactGroundMark, ImpactParticles, IMPACT_GRAIN, type ImpactGround } from './impact-vfx';

const BURST_MS = 860;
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

const FLAME = `
  varying vec2 page;
  uniform float age;
  uniform float opacity;
  uniform bool reduced;
  uniform bool pocket;
  ${IMPACT_GRAIN}
  void main() {
    vec2 p=vec2(page.x*2.-1.,page.y);
    float a=reduced?0.:age;
    float cell=gritNoise(vec2(p.y*4.-a*.007,p.x*3.+a*.002));
    float gust=(sin(p.y*7.+a*.009)+sin(p.y*15.-a*.014))*.105;
    float root=abs(p.x+gust*p.y);
    float tongue=(1.-p.y)*(.56+cell*.86)-root;
    float serrated=gritNoise(vec2(p.x*11.,p.y*13.-a*.013));
    float edge=smoothstep(-.13,.105,tongue+serrated*.19)*smoothstep(0.,.13,p.y);
    float voids=smoothstep(.08,.54,cell+serrated*.18);
    float jet=smoothstep(.07,.60,(tongue+voids*.27)*(1.-p.y*.68));
    vec3 carbon=vec3(.47,.096,.039);
    vec3 flame=mix(carbon,vec3(1.,.40,.052),jet);
    flame=mix(flame,vec3(1.,.91,.53),pow(jet,4.)*.95);
    flame+=vec3(.19,.08,0.)*(1.-smoothstep(.02,.53,p.y));
    float entry=smoothstep(10.,pocket?46.:108.,age);
    float exit=1.-smoothstep(pocket?131.:217.,pocket?350.:560.,age);
    gl_FragColor=vec4(flame,opacity*edge*entry*exit*voids*(reduced?.58:.92));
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
  readonly flames: InstancedMesh<PlaneGeometry, ShaderMaterial>;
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
    const mark = impactGroundMark(group, this.ground, x, y, radius * 1.16, 'ember');
    mark.name = 'gunpowder-bash';
    const particles = new ImpactParticles(group, 'ember', this.camera);
    const flames = new InstancedMesh(new PlaneGeometry(1, 1), this.material(FLAME), 15);
    flames.renderOrder = .41;
    flames.frustumCulled = false;
    group.add(flames);
    const sweep = this.sweep(group, fromX, fromY, x, y, false);
    this.group.add(group);
    this.bursts.push({ group, mark, flames, sweep, particles, x, y, radius, direction: Math.atan2(y - fromY, x - fromX), age: 0 });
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
    const { age, x, y, radius, direction, mark, sweep, flames, particles } = burst;
    mark.material.uniforms['time']!.value = age / BURST_MS;
    mark.material.uniforms['alpha']!.value = strength * Math.min(1, (BURST_MS - age) / 240);
    sweep.visible = age < 180;
    sweep.material.uniforms['opacity']!.value = strength * (reduced ? .58 : .97) * Math.max(0, 1 - age / 180);
    const visualTime = reduced ? 164 : age;
    const wave = Math.min(1, visualTime / 280);
    flames.visible = age < 557;
    this.setFlame(flames.material, age, strength, reduced);
    const quality = this.quality();
    flames.count = quality === 'low' ? 7 : quality === 'mid' ? 11 : 15;
    if (flames.visible) {
      for (let i = 0; i < flames.count; i++) {
        const seed = ((i * 49 + 7) % 83) / 83;
        const a = direction + i * 2.39996 + (seed - .5) * .65;
        const distance = radius * (.12 + seed * .75) * (.46 + wave * .54);
        const px = x + Math.cos(a) * distance;
        const py = y + Math.sin(a) * distance;
        const height = (56 + 107 * seed) * (1 - wave * .35);
        this.pose.position.set(px, this.ground(px, py) + height * .49, py);
        if (this.camera) this.pose.quaternion.copy(this.camera.quaternion);
        this.pose.rotateZ((seed - .5) * .43);
        this.pose.scale.set(height * (.39 + seed * .33), height, 1);
        this.pose.updateMatrix();
        flames.setMatrixAt(i, this.pose.matrix);
      }
      flames.instanceMatrix.needsUpdate = true;
    }
    particles.update(x, y, this.ground, radius, age / 576, (age - 60) / 799, strength, reduced, direction);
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
    return new ShaderMaterial({
      vertexShader: VERTEX, fragmentShader, side: DoubleSide, transparent: true, depthTest: false,
      depthWrite: false, forceSinglePass: true,
      uniforms: { opacity: { value: 0 }, age: { value: 0 }, reduced: { value: false },
        pocket: { value: pocket }, ready: { value: ready } },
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
    this.releaseMesh(burst.flames);
    burst.flames.dispose();
  }

  /** 場景退役時取消預兆並釋放所有尚未結束的資源。 */
  dispose(): void {
    this.clearReady();
    for (const burst of this.bursts) this.releaseBurst(burst);
    for (const ignition of this.ignitions) this.releaseMesh(ignition.mesh);
    this.bursts.length = this.ignitions.length = 0;
  }
}
