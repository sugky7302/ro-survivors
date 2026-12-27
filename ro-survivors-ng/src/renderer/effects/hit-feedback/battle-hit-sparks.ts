import * as THREE from 'three';
import type { HitSpark } from '../battle-hit-feedback';

const MAX_ACTIVE_GROUPS = 144;
const MAX_PARTICLES = MAX_ACTIVE_GROUPS * 10;

/** 記錄單顆火花相對於命中點的三軸位移。 */
interface SparkParticle {
  readonly dx: number;
  readonly dy: number;
  readonly dz: number;
}

/** 讓同一次命中的粒子共用起始時間、顏色與離地高度。 */
interface SparkGroup {
  readonly hit: HitSpark;
  readonly startedAtMs: number;
  readonly lift: number;
  readonly color: THREE.Color;
  readonly particles: readonly SparkParticle[];
}

/** 使用單一加色粒子批次。達到上限時回收最舊的一組。 */
export class BattleHitSparks {
  private readonly groups: SparkGroup[] = [];
  private readonly geometry = new THREE.BufferGeometry();
  private readonly positions = this.attribute('position', 3);
  private readonly colors = this.attribute('sparkColor', 3);
  private readonly fades = this.attribute('sparkFade', 1);
  private readonly material = new THREE.ShaderMaterial({
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    vertexShader: `
      attribute vec3 sparkColor;
      attribute float sparkFade;
      varying vec3 vColor;
      varying float vFade;
      void main() {
        vColor = sparkColor;
        vFade = sparkFade;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = 3.0 + 4.0 * sparkFade;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vFade;
      void main() {
        float edge = max(0.0, 1.0 - length(gl_PointCoord - vec2(0.5)) * 2.0);
        gl_FragColor = vec4(vColor, edge * edge * vFade);
        #include <colorspace_fragment>
      }
    `,
  });
  private readonly points = new THREE.Points(this.geometry, this.material);
  private nextGroup = 0;

  /** 將共用粒子批次掛到受擊圖層，後續命中沿用同一組緩衝區。 */
  constructor(layer: THREE.Object3D) {
    this.points.name = 'battle-hit-sparks';
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.points.renderOrder = 10;
    layer.add(this.points);
  }

  /** 借出正式粒子批次供場景預編譯，不啟動火花或變更可見性。 */
  get shaderSource(): THREE.Points {
    return this.points;
  }

  /** 回報是否還有依可見時間前進的火花。 */
  get active(): boolean {
    return this.groups.length > 0;
  }

  /** 保留最新的火花群。超過上限時淘汰最舊一群。 */
  add(hit: HitSpark, ground: number, now: number): void {
    if (this.groups.length === MAX_ACTIVE_GROUPS) this.groups.shift();
    const rotation = this.nextGroup++ * 2.399963;
    const particles = Array.from({ length: hit.count }, (_, index) => {
      const angle = rotation + index * Math.PI * 2 / hit.count;
      const distance = 16 + (index % 4) * 6;
      return { dx: Math.cos(angle) * distance, dy: 10 + (index % 5) * 7, dz: Math.sin(angle) * distance };
    });
    this.groups.push({ hit, startedAtMs: now, lift: ground + 26, color: new THREE.Color(hit.color), particles });
  }

  /** 按視覺時間更新仍在播放的火花，並回收已結束的粒子組。 */
  update(now: number, opacity: number): void {
    let count = 0;
    let remainingGroups = 0;
    for (const group of this.groups) {
      const age = (now - group.startedAtMs) / group.hit.durationMs;
      if (age >= 1) continue;
      this.groups[remainingGroups++] = group;
      if (opacity <= 0) continue;
      const travel = 1 - (1 - age) ** 2;
      const fade = (1 - age) ** 2 * opacity;
      for (const particle of group.particles) {
        this.positions.setXYZ(
          count,
          group.hit.x + particle.dx * travel,
          group.lift + particle.dy * travel - 8 * age ** 2,
          group.hit.y + particle.dz * travel,
        );
        this.colors.setXYZ(count, group.color.r, group.color.g, group.color.b);
        this.fades.setX(count++, fade);
      }
    }
    this.groups.length = remainingGroups;
    this.geometry.setDrawRange(0, count);
    this.points.visible = count > 0;
    if (count === 0) return;
    for (const attribute of [this.positions, this.colors, this.fades]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, count * attribute.itemSize);
      attribute.needsUpdate = true;
    }
  }

  /** 從圖層移除粒子批次並釋放其繪製資源。 */
  dispose(): void {
    this.groups.length = 0;
    this.points.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }

  /** 按粒子上限預留可逐幀更新的頂點屬性。 */
  private attribute(name: string, size: number): THREE.BufferAttribute {
    const attribute = new THREE.BufferAttribute(new Float32Array(MAX_PARTICLES * size), size);
    attribute.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute(name, attribute);
    return attribute;
  }
}

// 負值讓冰牢覆霜。一般閃白與化光仍使用非負值，沿用相同的實例欄位。
export const MONSTER_HIT_COLOR = /* glsl */ `
  vec3 monsterHitColor(vec4 source, float signal) {
    if (signal < 0.0) {
      float shade = dot(source.rgb, vec3(0.299, 0.587, 0.114));
      vec3 frost = mix(vec3(0.42, 0.48, 0.63), vec3(0.89, 0.96, 1.0), sqrt(clamp(shade, 0.0, 1.0)));
      float rim = smoothstep(0.06, 0.7, fwidth(source.a));
      return mix(mix(source.rgb, frost, 0.64), vec3(0.89, 0.97, 1.0), rim * 0.42);
    }
    return mix(source.rgb, vec3(1.0), min(1.0, signal)) + max(0.0, signal - 1.0);
  }
`;

/** 使用原始貼圖覆霜與閃白。化光可用大於 1 的值疊加亮度。 */
export function monsterFlashUniform(material: THREE.MeshBasicMaterial): { value: number } {
  const flash = { value: 0 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms['monsterHitFlash'] = flash;
    shader.fragmentShader = MONSTER_HIT_COLOR + 'uniform float monsterHitFlash;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>',
      '#include <color_fragment>\ndiffuseColor.rgb = monsterHitColor(diffuseColor, monsterHitFlash);',
    ).replace('#include <colorspace_fragment>', '');
  };
  return flash;
}
