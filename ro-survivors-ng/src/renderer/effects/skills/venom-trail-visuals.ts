import {
  type Camera, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Object3D, PlaneGeometry, ShaderMaterial,
} from 'three';
import type { AssassinFx } from './assassin-fx-art';
import { IMPACT_GRAIN, type ImpactGround, impactGroundMark } from './impact-vfx';

const LIFE_MS = 1100;
const PLUMES = 10;
const BUBBLES = 6;

const VERTEX = `
  attribute float particle;
  varying vec2 page;
  varying float seed;
  void main() {
    page = uv * 2. - 1.;
    seed = particle;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
  }
`;

const FRAGMENT = `
  varying vec2 page;
  varying float seed;
  uniform float phase;
  uniform float motion;
  uniform float strength;
  ${IMPACT_GRAIN}

  void main() {
    vec2 p = page;
    float t = phase * motion;
    float edge = 1. - smoothstep(.72, .98, max(abs(p.x), abs(p.y)));
    if (seed >= 10.) {
      float shell = 1. - smoothstep(.02, .13, abs(length(p) - .66));
      float shine = 1. - smoothstep(.02, .30, distance(p, vec2(-.25, .36)));
      gl_FragColor = vec4(mix(vec3(.51,.72,.18), vec3(.88,1.,.61), shine),
        edge * (shell*.78 + shine*.47) * (1. - smoothstep(.30,.53,phase)) * strength);
      return;
    }
    vec2 flow = vec2(.61,-1.09) * t + vec2(seed*1.73,seed*.59);
    float folds = gritNoise(p * 3.75 + flow);
    float wisps = gritNoise(p * 8.1 - flow * .78);
    vec2 bent = p + vec2(folds-.5,wisps-.5) * .38;
    float distanceToCloud = length(bent * vec2(1., 1.12));
    float envelope = 1. - smoothstep(.23,.91,distanceToCloud);
    float density = envelope * (.43 + folds*.42 + wisps*.15);
    float tint = clamp(folds*.82 + wisps*.37,0.,1.);
    vec3 purple = mix(vec3(.29,.12,.47),vec3(.69,.32,.89),tint);
    float spores = smoothstep(.63,.86,gritNoise(p*11.3 + flow*1.63)) * envelope;
    vec3 color = mix(purple,vec3(.62,.84,.28),spores*.88);
    float delay = mod(seed,5.)*.017;
    float rise = smoothstep(delay,delay+.14,phase);
    float fade = 1. - smoothstep(.82,1.,phase);
    gl_FragColor = vec4(color,density*edge*rise*fade*strength);
  }
`;

/** 一列霧、毒泡與腐蝕點共用一個接觸時鐘，最遠只到原牙列終點。 */
interface VenomTrail {
  readonly batch: InstancedMesh<PlaneGeometry, ShaderMaterial>;
  readonly marks: readonly ReturnType<typeof impactGroundMark>[];
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly reach: number;
  age: number;
}

/** 用單一粒子批次沿毒牙路徑擴散。在低特效或減少動態時保留靜態霧團。 */
export class VenomTrailVisuals {
  private readonly trails: VenomTrail[] = [];
  private readonly pose = new Object3D();

  /** 重用戰場相機和地表查詢。毒霧與腐蝕印記使用同一組命中座標。 */
  constructor(private readonly group: Group, private readonly ground: ImpactGround, private readonly camera?: Camera) {}

  /** 根據正式命中射線開一列霧。最多保留兩列，連續施放時回收最舊批次。 */
  add(event: AssassinFx): void {
    if (this.trails.length === 2) this.release(this.trails.shift()!);
    const { x, y, radius: reach, angle = 0 } = event;
    const geometry = new PlaneGeometry(1, 1);
    geometry.setAttribute('particle', new InstancedBufferAttribute(
      Float32Array.from({ length: PLUMES + BUBBLES }, (_, index) => index), 1));
    const material = new ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, depthTest: false,
      uniforms: { phase: { value: 0 }, strength: { value: 0 }, motion: { value: 1 } },
    });
    const batch = new InstancedMesh(geometry, material, PLUMES + BUBBLES);
    batch.name = 'venom-trail';
    batch.instanceMatrix.setUsage(DynamicDrawUsage);
    batch.frustumCulled = false;
    batch.renderOrder = 0.58;
    this.group.add(batch);
    const marks = [0.05, 0.32, 0.63, 0.88].map(fraction =>
      impactGroundMark(this.group, this.ground, x + Math.cos(angle) * reach * fraction,
        y + Math.sin(angle) * reach * fraction, 25, 'ember', 0, undefined, undefined, 0x823aaf));
    this.trails.push({ batch, marks, x, y, angle, reach, age: 0 });
  }

  /** 推進霧形、毒泡與貼地腐蝕紋。主團跨過牙尖退場，最後一段才淡出。 */
  update(dt: number, opacity: number, simplified: boolean): void {
    for (let index = this.trails.length - 1; index >= 0; index--) {
      const trail = this.trails[index]!;
      const phase = (trail.age += dt) / LIFE_MS;
      if (phase >= 1) {
        this.release(trail);
        this.trails.splice(index, 1);
        continue;
      }
      const { batch, marks } = trail;
      batch.count = simplified ? 5 : PLUMES + BUBBLES;
      batch.material.uniforms['phase']!.value = phase;
      batch.material.uniforms['motion']!.value = simplified ? 0 : 1;
      batch.material.uniforms['strength']!.value = opacity * (simplified ? 0.69 : 0.98);
      for (let i = 0; i < batch.count; i++) this.position(trail, i, simplified ? 0.45 : phase);
      batch.instanceMatrix.needsUpdate = true;
      for (const mark of marks) {
        mark.material.uniforms['time']!.value = 0.27 + phase * 0.75;
        mark.material.uniforms['alpha']!.value = opacity * 0.63 * (1 - phase);
      }
    }
  }

  /** 以牙列為基準交錯擺放煙團。泡沫只從第一個命中點上浮。 */
  private position(trail: VenomTrail, index: number, phase: number): void {
    const bubble = index >= PLUMES;
    const secondary = index >= 5;
    const slot = index % 5;
    const along = bubble ? 7 + slot * 5 : trail.reach * (slot / 5 + (secondary ? 0.095 : 0.045));
    const side = index % 2 ? -1 : 1;
    const spread = side * (bubble ? 23 + slot * 5 + phase * 30 : 14 + phase * (secondary ? 23 : 19));
    const u = Math.cos(trail.angle);
    const v = Math.sin(trail.angle);
    const x = trail.x + u * along - v * spread;
    const y = trail.y + v * along + u * spread;
    const lift = bubble ? 19 + slot * 6 + phase * 145 : 18 + (secondary ? 29 : 12) * phase + slot * 2;
    const size = bubble ? 15 + slot * 3 : 78 + slot * 5 + phase * (secondary ? 44 : 62);
    this.pose.position.set(x, this.ground(x, y) + lift, y);
    if (this.camera) this.pose.quaternion.copy(this.camera.quaternion);
    else this.pose.quaternion.identity();
    this.pose.rotateZ(side * (index * 0.27 + phase * 0.38));
    this.pose.scale.set(size, size * (bubble ? 1 : 0.71), 1);
    this.pose.updateMatrix();
    trail.batch.setMatrixAt(index, this.pose.matrix);
  }

  /** 場景結束時移除批次與腐蝕印記。 */
  dispose(): void {
    for (const trail of this.trails) this.release(trail);
    this.trails.length = 0;
  }

  /** 霧與地面材質只屬於當次接觸，可一起回收。 */
  private release(trail: VenomTrail): void {
    trail.batch.removeFromParent();
    trail.batch.geometry.dispose();
    trail.batch.material.dispose();
    trail.batch.dispose();
    for (const mark of trail.marks) {
      mark.removeFromParent();
      mark.geometry.dispose();
      mark.material.dispose();
    }
  }
}
