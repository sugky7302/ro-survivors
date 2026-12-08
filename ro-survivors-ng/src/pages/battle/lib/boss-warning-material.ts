import * as THREE from 'three';

import type { BattleBossAttackTelegraph } from '../model/battle-state';

const SHAPE = { circle: 0, cone: 1, line: 2, ring: 3 } as const;
const TINT = { poison: 0x73d24d, safe: 0x77ef86, shadow: 0x703b8c, tier3: 0xad61ff } as const;

/** 原作 ke／FS：外框固定可見，填色由近端向外推進。 */
export class BossWarningMaterial extends THREE.MeshBasicMaterial {
  private readonly warningUniforms = {
    warningShape: { value: 0 },
    warningSize: { value: new THREE.Vector2() },
    warningInset: { value: 0 },
    warningProgress: { value: 0 },
    warningTime: { value: 0 },
  };

  constructor() {
    super({ transparent: true, side: THREE.DoubleSide, depthWrite: false, depthTest: false, toneMapped: false });
    this.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.warningUniforms);
      shader.vertexShader = `varying vec2 warningPoint;\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nwarningPoint = position.xy;',
      );
      shader.fragmentShader = `${WARNING_FRAGMENT}\n${shader.fragmentShader}`.replace(
        '#include <color_fragment>', '#include <color_fragment>\napplyWarning(warningPoint, diffuseColor);',
      );
    };
  }

  override customProgramCacheKey(): string {
    return 'boss-warning';
  }

  update(warning: BattleBossAttackTelegraph): void {
    const elapsed = THREE.MathUtils.clamp(warning.totalMs - warning.remainingMs, 0, warning.totalMs);
    const uniforms = this.warningUniforms;
    uniforms.warningShape.value = SHAPE[warning.kind];
    uniforms.warningSize.value.set(warning.radius, warning.kind === 'line' ? warning.width : warning.radius);
    uniforms.warningInset.value = warning.kind === 'ring' ? warning.innerRadius : warning.kind === 'cone' ? warning.halfAngle : 0;
    uniforms.warningProgress.value = warning.totalMs > 0 ? elapsed / warning.totalMs : 0;
    uniforms.warningTime.value = elapsed / 1000;
    this.opacity = Math.min(1, elapsed / 140);
    this.color.setHex(warning.tint ? TINT[warning.tint] : 0xff2e1a);
  }
}

const WARNING_FRAGMENT = /* glsl */ `
  varying vec2 warningPoint;
  uniform int warningShape;
  uniform vec2 warningSize;
  uniform float warningInset;
  uniform float warningProgress;
  uniform float warningTime;

  void applyWarning(vec2 point, inout vec4 color) {
    float radius = warningSize.x;
    float radial = length(point);
    float edge = radial - radius;
    float front = radial - radius * warningProgress;
    if (warningShape == 1) {
      float angle = abs(atan(point.y, point.x));
      edge = max(edge, radial * sin(clamp(angle - warningInset, -1.5, 1.5)));
    } else if (warningShape == 2) {
      vec2 sides = abs(point) - warningSize * 0.5;
      edge = max(sides.x, sides.y);
      front = point.x + radius * 0.5 - radius * warningProgress;
    } else if (warningShape == 3) {
      edge = max(edge, warningInset - radial);
      front = radial - mix(warningInset, radius, warningProgress);
    }

    float edgeAntialias = max(fwidth(edge), 0.001);
    float outline = 1.0 - smoothstep(0.6, 0.6 + edgeAntialias * 1.5, abs(edge));
    float halo = exp(-abs(edge) / 7.0);
    float fillAntialias = max(fwidth(front), 0.001);
    float filled = 1.0 - smoothstep(-fillAntialias, fillAntialias, front);
    float movingEdge = exp(-abs(front) / 5.0) * step(0.001, warningProgress) * step(warningProgress, 0.999);
    float pulse = 0.9 + 0.1 * sin(warningTime * 9.0);
    float body = (0.07 + 0.16 * smoothstep(-radius * 0.6, 0.0, edge)) * pulse;
    color.rgb = mix(color.rgb, mix(color.rgb, vec3(1.0), 0.6), min(1.0, outline * 0.55 + movingEdge * 0.7));
    color.a *= min(1.0, body + filled * 0.2 + outline * 0.9 + halo * 0.32 + movingEdge * 0.55);
  }
`;
