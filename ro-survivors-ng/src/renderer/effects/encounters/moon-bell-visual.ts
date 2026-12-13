import * as THREE from 'three';
import type { BattleMoonBell } from '@game/presentation';

/** 頭目鐘罩屬於戰鬥預警，直接加入場景並獨立於玩家的特效透明度。 */
export class MoonBellVisual {
  readonly root = new THREE.Group();
  private readonly ground = new THREE.Mesh(new THREE.PlaneGeometry(5200, 5200), new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    uniforms: {
      radius: { value: 150 }, charge: { value: 0 }, sealed: { value: 0 }, opacity: { value: 1 },
    },
    vertexShader: `
      varying vec2 local;
      void main() {
        local = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float radius;
      uniform float charge;
      uniform float sealed;
      uniform float opacity;
      varying vec2 local;
      void main() {
        float d = length(local);
        float front = mix(2600.0, radius * 1.05, charge);
        float edge = exp(-abs(d - front) / 18.0);
        float danger = (smoothstep(front, front + 60.0, d) * 0.24 + edge * 0.5)
          * (1.0 - smoothstep(2200.0, 2600.0, d));
        float rim = exp(-abs(d / radius - 1.0) * 30.0);
        float fill = (1.0 - smoothstep(0.0, radius, d)) * (0.19 + sealed * 0.17);
        vec3 color = mix(vec3(1.0, 0.82, 0.4), vec3(1.0, 0.18, 0.1), max(sealed, step(radius * 1.05, d)));
        gl_FragColor = vec4(color, min(1.0, rim + fill + danger) * opacity);
      }
    `,
  }));
  private readonly beam = new THREE.Mesh(new THREE.CylinderGeometry(95, 150, 170, 40, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffd884, side: THREE.DoubleSide, transparent: true, depthWrite: false }));
  private readonly bell = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(96, 0), new THREE.Vector2(110, 4), new THREE.Vector2(110, 12),
    new THREE.Vector2(101, 21), new THREE.Vector2(94, 40), new THREE.Vector2(91, 93),
    new THREE.Vector2(81, 117), new THREE.Vector2(54, 134), new THREE.Vector2(0, 136),
  ], 40), new THREE.MeshBasicMaterial({ color: 0xaf783d, side: THREE.DoubleSide, transparent: true }));
  private readonly canvas = document.createElement('canvas');
  private readonly counter: THREE.Sprite;
  private lastLabel = '';

  /** 建立鐘罩、倒數與地面提示，由呼叫端把根節點掛到場景。 */
  constructor() {
    this.canvas.width = 128;
    this.canvas.height = 64;
    this.counter = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(this.canvas), depthTest: false, depthWrite: false,
    }));
    this.counter.scale.set(88, 44, 1);
    this.counter.position.y = 560;
    this.counter.renderOrder = 9;
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.y = 3;
    this.ground.renderOrder = 2;
    this.bell.position.y = 170;
    this.beam.position.y = 85;
    this.beam.renderOrder = 3;
    this.root.add(this.ground, this.beam, this.bell, this.counter);
  }

  /** 依鐘罩狀態更新蓄力範圍、封印提示與地面高度。 */
  update(bell: BattleMoonBell, height: number): void {
    const charge = 1 - bell.remainingMs / bell.totalMs;
    const color = bell.sealed ? 0xff352a : 0xffd884;
    this.root.position.set(bell.x, height, bell.y);
    this.ground.material.uniforms['radius'].value = bell.radius;
    this.ground.material.uniforms['charge'].value = charge;
    this.ground.material.uniforms['sealed'].value = Number(bell.sealed);
    this.ground.material.uniforms['opacity'].value = bell.opacity;
    this.beam.material.color.setHex(color);
    this.beam.material.opacity = (0.14 + 0.25 * charge) * bell.opacity;
    this.bell.material.color.setHex(bell.sealed ? 0xbd472b : 0xaf783d);
    this.bell.material.opacity = bell.opacity;
    this.bell.rotation.z = bell.tolled ? Math.sin((1 - bell.opacity) * Math.PI * 5) * 0.12 * bell.opacity : 0;
    this.counter.visible = !bell.tolled;

    const seconds = Math.ceil(bell.remainingMs / 1000);
    const label = bell.tolled ? '' : String(seconds);
    const key = label + Number(bell.sealed);
    if (this.lastLabel === key) return;
    this.lastLabel = key;
    const context = this.canvas.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = '900 48px Nunito, sans-serif';
    context.strokeStyle = '#5a1a14';
    context.lineWidth = 8;
    context.strokeText(label, 64, 32);
    context.fillStyle = bell.sealed ? '#ff837a' : '#fff1d6';
    context.fillText(label, 64, 32);
    this.counter.material.map!.needsUpdate = true;
  }

  /** 移除整組預警並釋放私有網格、材質與倒數貼圖。 */
  dispose(): void {
    this.root.removeFromParent();
    for (const mesh of [this.ground, this.beam, this.bell]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.counter.material.map?.dispose();
    this.counter.material.dispose();
  }
}
