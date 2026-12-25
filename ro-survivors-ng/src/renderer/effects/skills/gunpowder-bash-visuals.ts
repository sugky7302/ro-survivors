import {
  type Group, Mesh, PlaneGeometry, ShaderMaterial,
} from 'three';
import type { BattleDisplaySettings } from '../../scene/battle-render-services';

const LIFETIME_MS = 520;
const MAX_BURSTS = 4;

const vertexShader = `
  varying vec2 point;
  void main() {
    point = uv * 2.0 - 1.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = `
  uniform float ageMs;
  uniform float strength;
  uniform float detail;
  uniform bool reduced;
  varying vec2 point;

  void main() {
    float dist = length(point);
    float angle = atan(point.y, point.x);
    float waveTime = max(0.0, ageMs - 65.0);
    float travel = clamp(waveTime / 200.0, 0.0, 1.0);
    float waveFade = smoothstep(56.0, 82.0, ageMs) * (1.0 - smoothstep(170.0, 370.0, ageMs));
    float flash = (1.0 - smoothstep(4.0, 65.0, ageMs)) * (1.0 - smoothstep(0.02, 0.27, dist));
    float crest = 0.22 + 0.71 * (1.0 - pow(1.0 - travel, 1.6));
    crest += (0.022 * sin(angle * 9.0 + travel * 6.0) + 0.016 * cos(angle * 17.0 - travel * 9.0)) * detail;
    if (reduced) {
      flash *= 0.38;
      crest = 0.91;
      waveFade = 0.72 * smoothstep(50.0, 125.0, ageMs) * (1.0 - smoothstep(155.0, 400.0, ageMs));
    }
    float front = dist - crest;
    float heat = (1.0 - smoothstep(0.018, 0.068, abs(front))) * waveFade;
    float flame = smoothstep(-0.21, -0.038, front) * (1.0 - smoothstep(0.0, 0.06, front)) * waveFade;
    flame *= 0.66 + 0.34 * sin(angle * 13.0 - travel * 10.0);
    float hotCore = (1.0 - smoothstep(0.15, 0.61, dist)) *
      smoothstep(48.0, 112.0, ageMs) * (1.0 - smoothstep(120.0, 295.0, ageMs));

    float embers = 0.0;
    if (!reduced && detail > 0.0) {
      float sector = (angle + 3.141593) * (detail > 0.8 ? 2.55 : 1.59);
      float id = floor(sector);
      float origin = 0.42 + 0.43 * fract(sin(id * 43.13 + 12.1) * 9531.15);
      float tail = clamp((ageMs - 182.0) / 338.0, 0.0, 1.0);
      vec2 ember = vec2((fract(sector) - 0.5) * max(dist, 0.2), dist - origin - tail * 0.09);
      embers = (1.0 - smoothstep(0.009, 0.029, length(ember))) *
        smoothstep(185.0, 256.0, ageMs) * (1.0 - tail) * 0.62;
    }
    vec3 fire = mix(vec3(0.92, 0.19, 0.028), vec3(1.0, 0.78, 0.27), clamp(heat + embers, 0.0, 1.0));
    vec3 color = mix(fire, vec3(1.0, 0.98, 0.89), flash);
    float alpha = max(flash * 0.9, flame * 0.67 + heat * 0.63 + hotCore * 0.17 + embers);
    gl_FragColor = vec4(color, strength * min(0.88, alpha));
  }
`;

/** 場景共用地面幾何，個別火圈只保存呈現時間和材質參數。 */
interface ActiveBurst {
  readonly plane: Mesh<PlaneGeometry, ShaderMaterial>;
  ageMs: number;
}

/** 以接觸事件為時間起點。物件池只隨場景初始化和釋放。 */
export class GunpowderBashVisuals {
  private geometry?: PlaneGeometry;
  private readonly bursts: ActiveBurst[] = [];
  private readonly reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

  /** 借用場景圖層與地面高度。特效先於頭目預警、角色血條及獨立浮字圖層繪製。 */
  constructor(
    private readonly group: Group,
    private readonly ground: (x: number, y: number) => number,
    private readonly quality: () => BattleDisplaySettings['fxQuality'],
  ) {}

  /** 在實際命中處固定世界座標，獨立於受擊目標的生命週期。 */
  add(x: number, y: number, radius: number): void {
    const burst = this.bursts.find(candidate => !candidate.plane.visible)
      ?? (this.bursts.length < MAX_BURSTS ? this.createBurst() :
        this.bursts.reduce((oldest, candidate) => candidate.ageMs > oldest.ageMs ? candidate : oldest));
    burst.ageMs = 0;
    burst.plane.position.set(x, this.ground(x, y) + 4, y);
    burst.plane.scale.setScalar(radius / 0.93);
    burst.plane.material.uniforms['strength']!.value = 0;
    burst.plane.visible = true;
  }

  /** 使用場景的可見戰鬥時間。低品質及減少動態效果會保留範圍邊緣。 */
  update(dtMs: number, opacity: number): void {
    if (!this.bursts.length) return;
    const quality = this.quality();
    const detail = quality === 'high' ? 1 : quality === 'mid' ? 0.55 : 0;
    for (const burst of this.bursts) {
      if (!burst.plane.visible) continue;
      if (burst.ageMs >= LIFETIME_MS) {
        burst.plane.visible = false;
        continue;
      }
      const { uniforms } = burst.plane.material;
      uniforms['ageMs']!.value = burst.ageMs;
      uniforms['strength']!.value = opacity;
      uniforms['detail']!.value = detail;
      uniforms['reduced']!.value = this.reducedMotion?.matches ?? false;
      burst.ageMs += dtMs;
    }
  }

  /** 移除活躍及閒置物件。場景卸載時釋放所有 GPU 資源。 */
  dispose(): void {
    for (const { plane } of this.bursts) {
      plane.removeFromParent();
      plane.material.dispose();
    }
    this.bursts.length = 0;
    this.geometry?.dispose();
    this.geometry = undefined;
  }

  /** 當現有物件都在使用時擴充池，所有火圈共用單一幾何。 */
  private createBurst(): ActiveBurst {
    this.geometry ??= new PlaneGeometry(2, 2);
    const plane = new Mesh(this.geometry, new ShaderMaterial({
      vertexShader, fragmentShader, transparent: true, depthWrite: false,
      uniforms: {
        ageMs: { value: 0 }, strength: { value: 0 }, detail: { value: 0 }, reduced: { value: false },
      },
    }));
    plane.name = 'gunpowder-bash';
    plane.rotation.x = -Math.PI / 2;
    plane.renderOrder = 0;
    this.group.add(plane);
    const burst = { plane, ageMs: 0 };
    this.bursts.push(burst);
    return burst;
  }
}
