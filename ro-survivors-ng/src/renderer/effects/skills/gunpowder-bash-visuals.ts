import {
  type Camera, CylinderGeometry, type Group, Mesh, PlaneGeometry, ShaderMaterial,
  Texture, TextureLoader, DoubleSide,
} from 'three';
import type { BattleDisplaySettings } from '../../scene/battle-render-services';

const LIFETIME_MS = 860;
const IGNITION_MS = 350;
const MAX_BURSTS = 4;
const MAX_IGNITIONS = 64;
const WAVE_START_MS = 56;
const WAVE_TRAVEL_MS = 226;

const vertexShader = `
  varying vec2 tex;
  void main() {
    tex = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const groundShader = `
  uniform float ageMs;
  uniform float strength;
  uniform float detail;
  uniform float crest;
  uniform bool reduced;
  uniform bool textured;
  uniform sampler2D art;
  varying vec2 tex;

  void main() {
    vec2 point = tex * 2.0 - 1.0;
    float dist = length(point);
    float angle = atan(point.y, point.x);
    float grit = textured ? texture2D(art, tex).r : 0.64 + sin(dist * 37.0 + angle * 9.0) * 0.24;
    float front = dist - crest;
    float flare = (1.0 - smoothstep(20.0, 122.0, ageMs)) * (1.0 - smoothstep(0.06, 0.46, dist));
    float heatLife = smoothstep(13.0, 70.0, ageMs) * (1.0 - smoothstep(200.0, 465.0, ageMs));
    float rim = (1.0 - smoothstep(0.028, 0.16, abs(front + 0.025))) * heatLife;
    float inside = (1.0 - smoothstep(-0.21, 0.025, front)) * heatLife;
    if (reduced) {
      flare *= 0.34;
      rim *= 0.8;
      inside *= 0.56;
    }
    float scorch = smoothstep(170.0, 295.0, ageMs) * (1.0 - smoothstep(526.0, 858.0, ageMs)) *
      (1.0 - smoothstep(0.38, 1.01, dist + 0.075 * sin(angle * 11.0))) * (0.48 + 0.52 * grit);
    float ember = 0.0;
    if (!reduced && detail > 0.0) {
      float sector = (angle + 3.141593) * (detail > 0.8 ? 4.6 : 3.0);
      float id = floor(sector);
      float origin = 0.27 + 0.64 * fract(sin(id * 43.13 + 12.1) * 9531.15);
      float tail = clamp((ageMs - 190.0) / 666.0, 0.0, 1.0);
      vec2 spark = vec2((fract(sector) - 0.5) * max(dist, 0.2), dist - origin - tail * 0.073);
      ember = (1.0 - smoothstep(0.006, 0.026, length(spark))) *
        smoothstep(190.0, 270.0, ageMs) * (1.0 - tail) * (0.42 + 0.58 * grit);
    }
    float light = max(flare * 0.98, rim * 0.91 + inside * (0.23 + 0.23 * grit));
    vec3 copper = mix(vec3(0.76, 0.093, 0.012), vec3(1.0, 0.60, 0.16), clamp(rim + grit * 0.32, 0.0, 1.0));
    vec3 color = mix(vec3(0.115, 0.041, 0.025), copper, clamp(light * 2.25 + ember, 0.0, 1.0));
    color = mix(color, vec3(1.0, 0.96, 0.76), clamp(flare * 1.9 + ember * 0.7, 0.0, 1.0));
    gl_FragColor = vec4(color, strength * min(0.93, light + scorch * 0.43 + ember * 0.8));
  }
`;

const flameShader = `
  uniform float ageMs;
  uniform float strength;
  uniform float detail;
  uniform bool ignition;
  uniform bool reduced;
  uniform bool textured;
  uniform sampler2D art;
  varying vec2 tex;

  void main() {
    float time = max(0.0, ageMs - (ignition ? 0.0 : 56.0));
    float life = ignition
      ? smoothstep(14.0, 52.0, time) * (1.0 - smoothstep(125.0, 350.0, time))
      : smoothstep(0.0, 38.0, time) * (1.0 - smoothstep(171.0, 324.0, time));
    float u = tex.x * (ignition ? 1.65 : 9.0);
    float a = sin(u * 6.28 + time * 0.035);
    float b = sin(u * 15.7 - time * 0.026);
    if (reduced) { a = 0.0; b = 0.0; }
    float tongue = 0.52 + a * 0.21 + b * (0.07 + detail * 0.15);
    vec2 tiled = vec2(fract(u + a * 0.13), clamp(tex.y * (0.88 + b * 0.13), 0.0, 1.0));
    vec4 native = textured ? texture2D(art, tiled) : vec4(1.0, 0.58 + 0.36 * a, 0.19, 0.84);
    float silhouette = (1.0 - smoothstep(tongue - 0.15, tongue + 0.18, tex.y)) * smoothstep(0.0, 0.18, tex.y);
    if (ignition) silhouette *= 1.0 - smoothstep(0.20, 0.49, abs(tex.x - 0.5) + tex.y * 0.14);
    vec3 color = mix(vec3(0.71, 0.072, 0.01), vec3(1.0, 0.72, 0.24), clamp(native.g + (1.0 - tex.y) * 0.20, 0.0, 1.0));
    gl_FragColor = vec4(color, strength * silhouette * life * native.a * (reduced ? 0.52 : 0.92));
  }
`;

/** 讓地面光、環狀火牆與受擊火舌各自持有呈現時間。 */
interface ActiveBurst {
  readonly plane: Mesh<PlaneGeometry, ShaderMaterial>;
  readonly wall: Mesh<CylinderGeometry, ShaderMaterial>;
  ageMs: number;
  radius: number;
}

/** 受擊反應從實際傷害事件取座標，與地面的環狀火牆共用火焰貼圖。 */
interface Ignition {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  ageMs: number;
}

/** 既有怒爆的熱光與火環貼圖，分別用於地面與抬升火牆。 */
interface FireArt {
  readonly heat?: string | null;
  readonly flame?: string | null;
}

/** 以接觸事件為時間起點。地面效果跟隨地形，並使用頭目預警之前的透明排序。 */
export class GunpowderBashVisuals {
  private readonly bursts: ActiveBurst[] = [];
  private readonly ignitions: Ignition[] = [];
  private readonly reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  private readonly emptyTexture = new Texture();
  private ignitionGeometry?: PlaneGeometry;
  private heat?: Texture;
  private flame?: Texture;
  private startedArt = false;
  private disposed = false;

  /** 借用地面高度、相機和素材索引。場景卸載時由此圖層釋放貼圖與網格。 */
  constructor(
    private readonly group: Group,
    private readonly ground: (x: number, y: number) => number,
    private readonly quality: () => BattleDisplaySettings['fxQuality'],
    private readonly camera?: Camera,
    private readonly art: FireArt = {},
  ) {}

  /** 在實際命中處固定中心，並把平面各頂點貼合附近高度。 */
  add(x: number, y: number, radius: number): void {
    this.loadArt();
    const burst = this.bursts.find(candidate => !candidate.plane.visible)
      ?? (this.bursts.length < MAX_BURSTS ? this.createBurst() :
        this.bursts.reduce((oldest, candidate) => candidate.ageMs > oldest.ageMs ? candidate : oldest));
    burst.ageMs = 0;
    burst.radius = radius;
    const origin = this.ground(x, y);
    burst.plane.position.set(x, origin + 6, y);
    burst.plane.scale.set(radius * 1.12, 1, radius * 1.12);
    const points = burst.plane.geometry.attributes['position']!;
    for (let i = 0; i < points.count; i++) {
      const sampleX = x + points.getX(i) * burst.plane.scale.x;
      const sampleY = y + points.getZ(i) * burst.plane.scale.z;
      points.setY(i, this.ground(sampleX, sampleY) - origin);
    }
    points.needsUpdate = true;
    burst.wall.position.set(x, origin, y);
    burst.plane.material.uniforms['strength']!.value = 0;
    burst.wall.material.uniforms['strength']!.value = 0;
    burst.plane.visible = burst.wall.visible = true;
  }

  /** 每個實際受火傷的敵人短暫出現火舌。高密度時復用最早的效果。 */
  ignite(x: number, y: number, radius: number): void {
    this.loadArt();
    const ignition = this.ignitions.find(candidate => !candidate.mesh.visible) ??
      (this.ignitions.length < MAX_IGNITIONS ? this.createIgnition() :
        this.ignitions.reduce((oldest, candidate) => candidate.ageMs > oldest.ageMs ? candidate : oldest));
    ignition.ageMs = 0;
    const height = Math.max(48, Math.min(68, radius * 2.9));
    ignition.mesh.position.set(x, this.ground(x, y) + height * 0.53, y);
    ignition.mesh.scale.set(height * 0.82, height, 1);
    ignition.mesh.material.uniforms['strength']!.value = 0;
    ignition.mesh.visible = true;
  }

  /** 依可見戰鬥時間推進。減少動態時使用固定範圍，移除火舌翻動與餘燼位移。 */
  update(dtMs: number, opacity: number): void {
    if (!this.bursts.length && !this.ignitions.length) return;
    const quality = this.quality();
    const detail = quality === 'high' ? 1 : quality === 'mid' ? 0.52 : 0;
    const reduced = this.reducedMotion?.matches ?? false;
    for (const burst of this.bursts) {
      if (!burst.plane.visible) continue;
      if (burst.ageMs >= LIFETIME_MS) {
        burst.plane.visible = burst.wall.visible = false;
        continue;
      }
      const progress = Math.max(0, Math.min(1, (burst.ageMs - WAVE_START_MS) / WAVE_TRAVEL_MS));
      const scale = reduced ? 1 : 0.23 + 0.77 * (1 - (1 - progress) ** 2);
      this.applyMaterial(burst.plane.material, burst.ageMs, opacity, detail, reduced, this.heat);
      burst.plane.material.uniforms['crest']!.value = scale / 1.12;
      this.applyMaterial(burst.wall.material, burst.ageMs, opacity, detail, reduced, this.flame);
      burst.wall.visible = burst.ageMs >= WAVE_START_MS && burst.ageMs < 380;
      if (burst.wall.visible) this.shapeWall(burst, scale, progress, reduced, detail);
      burst.ageMs += dtMs;
    }
    for (const ignition of this.ignitions) {
      if (!ignition.mesh.visible) continue;
      if (ignition.ageMs >= IGNITION_MS) {
        ignition.mesh.visible = false;
        continue;
      }
      if (this.camera) ignition.mesh.quaternion.copy(this.camera.quaternion);
      this.applyMaterial(ignition.mesh.material, ignition.ageMs, opacity, detail, reduced, this.flame);
      ignition.ageMs += dtMs;
    }
  }

  /** 各個火牆底部沿世界座標取樣。坡面不會切開圓周或留下懸空的平面。 */
  private shapeWall(burst: ActiveBurst, scale: number, progress: number, reduced: boolean, detail: number): void {
    const { wall } = burst;
    const points = wall.geometry.attributes['position']!;
    const uv = wall.geometry.attributes['uv']!;
    const radius = burst.radius * scale;
    const height = burst.radius * (reduced ? 0.18 : 0.60 - 0.21 * progress);
    for (let i = 0; i < points.count; i++) {
      const angle = uv.getX(i) * Math.PI * 2;
      const top = uv.getY(i);
      const flicker = reduced ? 1 : 0.79 + 0.17 * Math.sin(angle * 11 + burst.ageMs * 0.034) +
        0.12 * detail * Math.cos(angle * 19 - burst.ageMs * 0.025);
      const distance = radius + top * height * flicker * 0.23;
      const x = Math.sin(angle) * distance;
      const z = Math.cos(angle) * distance;
      const groundY = this.ground(wall.position.x + x, wall.position.z + z) - wall.position.y;
      points.setXYZ(i, x, groundY + 5 + top * height * flicker, z);
    }
    points.needsUpdate = true;
  }

  /** 更新材質而不重新建立網格。貼圖未就緒時使用內建色帶。 */
  private applyMaterial(material: ShaderMaterial, ageMs: number, opacity: number, detail: number, reduced: boolean, art?: Texture): void {
    material.uniforms['ageMs']!.value = ageMs;
    material.uniforms['strength']!.value = opacity;
    material.uniforms['detail']!.value = detail;
    material.uniforms['reduced']!.value = reduced;
    material.uniforms['art']!.value = art ?? this.emptyTexture;
    material.uniforms['textured']!.value = art !== undefined;
  }

  /** 初次需要火圈時才借用怒爆的素材。卸載後到達的貼圖立即釋放。 */
  private loadArt(): void {
    if (this.startedArt) return;
    this.startedArt = true;
    const loader = new TextureLoader();
    if (this.art.heat) loader.load(this.art.heat, texture => {
      if (this.disposed) texture.dispose();
      else this.heat = texture;
    });
    if (this.art.flame) loader.load(this.art.flame, texture => {
      if (this.disposed) texture.dispose();
      else this.flame = texture;
    });
  }

  /** 移除活躍及閒置物件。場景卸載時釋放所有圖層自有 GPU 資源。 */
  dispose(): void {
    for (const { plane, wall } of this.bursts) {
      for (const mesh of [plane, wall]) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    }
    for (const { mesh } of this.ignitions) {
      mesh.removeFromParent();
      mesh.material.dispose();
    }
    this.bursts.length = this.ignitions.length = 0;
    this.ignitionGeometry?.dispose();
    this.heat?.dispose();
    this.flame?.dispose();
    this.emptyTexture.dispose();
    this.disposed = true;
  }

  /** 地形與物件使用同一深度緩衝。此圖層只透過透明排序夾在地面與頭目預警之間。 */
  private material(fragmentShader: string, ignition = false): ShaderMaterial {
    return new ShaderMaterial({ vertexShader, fragmentShader, transparent: true, depthTest: false,
      depthWrite: false, side: DoubleSide, forceSinglePass: true,
      uniforms: {
        ageMs: { value: 0 }, strength: { value: 0 }, detail: { value: 0 }, crest: { value: 0 },
        ignition: { value: ignition }, reduced: { value: false }, textured: { value: false },
        art: { value: this.emptyTexture },
      },
    });
  }

  /** 建立一組可重用的地面與火環。頂點由各自落點更新，避免共用形變。 */
  private createBurst(): ActiveBurst {
    const plane = new Mesh(new PlaneGeometry(2, 2, 16, 16).rotateX(-Math.PI / 2), this.material(groundShader));
    const wall = new Mesh(new CylinderGeometry(1, 1, 1, 56, 1, true), this.material(flameShader));
    plane.name = 'gunpowder-bash';
    wall.name = 'gunpowder-bash-wall';
    plane.renderOrder = 0;
    plane.frustumCulled = false;
    wall.renderOrder = 0.25;
    wall.frustumCulled = false;
    this.group.add(plane, wall);
    const burst = { plane, wall, ageMs: 0, radius: 0 };
    this.bursts.push(burst);
    return burst;
  }

  /** 受擊火舌共用平面。顏色先於預警及角色本體繪製。 */
  private createIgnition(): Ignition {
    this.ignitionGeometry ??= new PlaneGeometry(1, 1);
    const mesh = new Mesh(this.ignitionGeometry, this.material(flameShader, true));
    mesh.name = 'gunpowder-bash-ignite';
    mesh.renderOrder = 0.5;
    this.group.add(mesh);
    const ignition = { mesh, ageMs: 0 };
    this.ignitions.push(ignition);
    return ignition;
  }
}
