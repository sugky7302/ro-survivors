import * as THREE from 'three';
import type { BattleMonsterState } from '@game/presentation';
import type { BattleRenderServices } from '../scene/battle-render-services';

/** 綁定怪物光暈的畫面依賴。各場景分別建立及釋放實例。 */
export function bindMonsterGroundAura(services: BattleRenderServices) {
  const { getMonster } = services;

  const ELITE_AURA_COLOR = 0xffc83c;
  const GROUND_SQUASH = Math.sin(40 * Math.PI / 180);

  /** 原作 `walk` 和 `emit` 各乘一次精靈色。輸出保留每通道的原始 RGB。 */
  function compositeMonsterTint(tint: number): number {
    /** 以 8 位元顏色乘上同一通道的倍率。 */
    const squared = (shift: number): number => {
      const value = (tint >> shift) & 255;
      return Math.round(value * value / 255);
    };
    return (squared(16) << 16) | (squared(8) << 8) | squared(0);
  }

  /** 原作怪物腳下加色光暈。只為菁英與具專屬光暈資料的怪物建立。 */
  class MonsterGroundAura {
    private readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

    /** 以場景共用平面建立光暈。各怪物保有獨立的透明度。 */
    private constructor(
      geometry: THREE.PlaneGeometry, color: number,
      private readonly radiusX: number, private readonly radiusZ: number,
      private readonly elite: boolean,
    ) {
      const material = new THREE.ShaderMaterial({
        uniforms: {
          color: { value: new THREE.Color().setHex(color, THREE.LinearSRGBColorSpace) },
          opacity: { value: 0 },
        },
        vertexShader: `
          varying vec2 auraUv;
          void main() {
            auraUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 color;
          uniform float opacity;
          varying vec2 auraUv;
          void main() {
            float alpha = (1.0 - smoothstep(0.55, 1.0, length(auraUv - 0.5) * 2.0)) * opacity;
            gl_FragColor = vec4(color, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        side: THREE.DoubleSide,
      });
      this.mesh = new THREE.Mesh(geometry, material);
      this.mesh.rotation.x = -Math.PI / 2;
      this.mesh.renderOrder = 1;
      this.mesh.scale.set(radiusX, radiusZ, 1);
      this.mesh.visible = false;
    }

    /** 依怪物原始半徑與資料色建立光暈，再掛到場景。 */
    static attach(
      scene: THREE.Scene, geometry: THREE.PlaneGeometry,
      monster: Pick<BattleMonsterState, 'defId' | 'elite' | 'radius'>,
    ): MonsterGroundAura | undefined {
      const definition = getMonster(monster.defId);
      const color = definition?.aura ?? (monster.elite ? ELITE_AURA_COLOR : undefined);
      if (color === undefined) return undefined;
      const radius = (definition?.radius ?? monster.radius) * (monster.elite ? 1 : 1.3);
      const aura = new MonsterGroundAura(geometry, color, radius * 1.8, radius * 0.75 / GROUND_SQUASH, monster.elite);
      scene.add(aura.mesh);
      return aura;
    }

    /** 依原作脈動更新加色強度。取光暈周圍較高的地面，避免斜坡遮住光暈。 */
    update(
      x: number, z: number, stateTimeMs: number, visibility: number,
      heightAt: (x: number, z: number) => number,
    ): void {
      this.mesh.visible = visibility > 0;
      if (!this.mesh.visible) return;
      const ground = Math.max(heightAt(x, z), heightAt(x - this.radiusX, z),
        heightAt(x + this.radiusX, z), heightAt(x, z - this.radiusZ), heightAt(x, z + this.radiusZ));
      this.mesh.position.set(x, ground + 1, z);
      const mean = this.elite ? 0.35 : 0.7;
      const period = this.elite ? 180 : 220;
      this.mesh.material.uniforms['opacity'].value = visibility * (mean + 0.25 * Math.sin(stateTimeMs / period));
    }

    /** 畫面中的怪物消失時，立即收起原地的光暈。 */
    hide(): void {
      this.mesh.visible = false;
    }

    /** 移除光暈並釋放個別材質。場景負責釋放共用平面。 */
    dispose(): void {
      this.mesh.removeFromParent();
      this.mesh.material.dispose();
    }
  }

  return { compositeMonsterTint, MonsterGroundAura };
}
