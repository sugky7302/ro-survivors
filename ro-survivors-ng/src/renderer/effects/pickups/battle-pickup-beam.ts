import * as THREE from 'three';

const GROWTH_MS = 350;
// 原作 MG 使用半徑 16、4.5 及高度 200、260 的兩層光柱。
// 2026-12 加粗加高並多一層亮芯，讓裝備與卡片掉落在人群中也一眼看得到。
const BEAM_LAYERS = [
  { radius: 26, height: 320, opacity: 0.62 },
  { radius: 10, height: 420, opacity: 0.95 },
  { radius: 3.5, height: 480, opacity: 1 },
] as const;

const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = `
  uniform vec3 beamColor;
  uniform float beamOpacity;
  uniform float beamTime;
  varying vec2 vUv;

  void main() {
    // 光柱從地面向上淡出。窄亮帶向上移動，讓光柱保留品質色。
    float fade = pow(1.0 - vUv.y, 0.9);
    float pulse = 0.88 + 0.12 * sin(beamTime * 3.0);
    float band = fract(vUv.y * 1.5 - beamTime * 0.6);
    float rise = 0.22 * smoothstep(0.0, 0.15, band) * (1.0 - smoothstep(0.15, 0.3, band));
    gl_FragColor = vec4(beamColor, min(1.0, beamOpacity * fade * (pulse + rise)));
    #include <colorspace_fragment>
  }
`;

/** 在掉落物所在的地面呈現品質光柱。每支光柱擁有獨立的材質與播放時間。 */
export class BattlePickupBeam {
  private readonly group = new THREE.Group();
  private readonly layers: readonly THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>[];

  /** 配置三層光柱並加入場景。呼叫端須在掉落物消失時釋放。 */
  constructor(scene: THREE.Object3D, color: number, private readonly startedAtMs: number) {
    const beamColor = new THREE.Color(color);
    this.layers = BEAM_LAYERS.map(({ radius, height, opacity }) => {
      const geometry = new THREE.CylinderGeometry(radius, radius, height, 20, 1, true);
      geometry.translate(0, height / 2, 0);
      const material = new THREE.ShaderMaterial({
        vertexShader, fragmentShader,
        uniforms: {
          beamColor: { value: beamColor },
          beamOpacity: { value: opacity },
          beamTime: { value: 0 },
        },
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geometry, material);
      // 寶箱與其他掉落精靈的 renderOrder 為 2。保留地形的深度遮蔽。
      mesh.renderOrder = 3;
      this.group.add(mesh);
      return mesh;
    });
    scene.add(this.group);
  }

  /** 隨掉落物移動並推進光柱。減少動態效果時使用靜止的完整高度。 */
  render(x: number, ground: number, y: number, now: number, reducedMotion: boolean): void {
    const ageMs = now - this.startedAtMs;
    const growth = reducedMotion ? 1 : Math.min(1, ageMs / GROWTH_MS);
    const width = 1 + (1 - growth) * 1.5;
    this.group.position.set(x, ground, y);
    this.group.scale.set(width, growth, width);
    for (const { material } of this.layers) material.uniforms['beamTime']!.value = reducedMotion ? 0 : ageMs / 1000;
  }

  /** 從場景移除光柱，並回收三層網格及材質。 */
  dispose(): void {
    this.group.removeFromParent();
    for (const { geometry, material } of this.layers) {
      geometry.dispose();
      material.dispose();
    }
  }
}
