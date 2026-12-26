import type * as THREE from 'three';
import type { BattlePlayerState } from '@game/presentation';
import type { PaperdollLayer } from '../resources/paperdoll.types';
import type { SpriteAsset } from '../resources/sprite.types';
import { enhancedPaperdollFrame, paperdollFrameRect, placePaperdollBillboard } from './paperdoll-billboard';
import { SpriteBillboard } from './sprite-billboard';

const SAMPLE_MS = 100;
const SAMPLE_COUNT = 4;
const LIFETIME_MS = SAMPLE_COUNT * SAMPLE_MS;

/** 護盾破裂與增益清除可能落在不同影格，兩者都有效才顯示外套。 */
export function hasPsiMantle(player: Pick<BattlePlayerState, 'dead' | 'shield' | 'buffs'>): boolean {
  return !player.dead && player.shield > 0 && player.buffs.some(b => b.id === 'psiMantle' && b.remainingMs > 0);
}

/** 以四組獨立影格保留走動時的姿勢，借用角色圖集至外觀更換或離場。 */
export class PsiMantleTrail {
  private readonly samples = Array.from({ length: SAMPLE_COUNT }, () => ({
    time: -Infinity, x: 0, y: 0, ground: 0, layers: [] as SpriteBillboard[],
  }));
  private next = 0;

  /** 隱藏所有舊姿勢，供護盾失效或戰鬥倒轉時使用。 */
  clear(): void {
    for (const sample of this.samples) {
      sample.time = -Infinity;
      for (const layer of sample.layers) layer.object3d.visible = false;
    }
  }

  /** 依戰鬥時鐘取樣並淡出，停步時只更新既有殘影。 */
  render(scene: THREE.Scene, camera: THREE.Camera, player: Pick<BattlePlayerState, 'x' | 'y' | 'moving'>,
    ground: number, time: number, layers: readonly PaperdollLayer[], sources: ReadonlyMap<string, SpriteBillboard>,
    opacity: number): void {
    const last = this.samples[(this.next + SAMPLE_COUNT - 1) % SAMPLE_COUNT]!;
    if (player.moving && time - last.time >= SAMPLE_MS &&
        (time - last.time >= LIFETIME_MS || player.x !== last.x || player.y !== last.y)) {
      const sample = this.samples[this.next]!;
      this.next = (this.next + 1) % this.samples.length;
      Object.assign(sample, { x: player.x, y: player.y, ground, time });
      let count = 0;
      for (const { role, asset, entry, dx, dy } of layers) {
        if (role === 'falcon' || role === 'cart') continue;
        const source = sources.get(role);
        const map = (source?.object3d.material as THREE.MeshBasicMaterial | undefined)?.map;
        const frame = asset.data.frames[entry[0]];
        if (!map || !frame) continue;
        let ghost = sample.layers[count++];
        if (!ghost) {
          ghost = new SpriteBillboard(asset.image, 1);
          sample.layers.push(ghost);
          scene.add(ghost.object3d);
          const material = ghost.object3d.material as THREE.MeshBasicMaterial;
          material.alphaTest = 0.005;
          // 深色裝備只乘上藍色仍接近黑色，保留圖集透明度並補上藍光。
          material.color.setHex(0x76baff);
          material.onBeforeCompile = shader => {
            shader.fragmentShader = shader.fragmentShader.replace(
              '#include <color_fragment>',
              '#include <color_fragment>\ndiffuseColor.rgb += vec3(0.025, 0.14, 0.48);',
            );
          };
        }
        const image = map.image as SpriteAsset['image'];
        const rect = paperdollFrameRect(frame, dx, dy);
        ghost.setTexture(image, map);
        ghost.setFrame(image === asset.image ? rect : enhancedPaperdollFrame(rect));
        ghost.object3d.visible = true;
      }
      for (let i = count; i < sample.layers.length; i++) sample.layers[i]!.object3d.visible = false;
    }
    for (let i = 0; i < this.samples.length; i++) {
      const sample = this.samples[(this.next + i) % this.samples.length]!;
      // 前段與本體重疊，等姿勢分離後再加快淡出。
      const age = (time - sample.time) / LIFETIME_MS;
      const fade = 1 - age * age;
      for (const [index, layer] of sample.layers.entries()) {
        const mesh = layer.object3d;
        if (fade <= 0) mesh.visible = false;
        if (!mesh.visible) continue;
        mesh.renderOrder = 2 + (i + index / sample.layers.length) / this.samples.length;
        (mesh.material as THREE.MeshBasicMaterial).opacity = opacity * 0.55 * fade;
        placePaperdollBillboard(mesh, camera, sample.x, sample.ground, sample.y, index);
      }
    }
  }

  /** 在角色圖集釋放前移除殘影，保留圖集的所有權給角色。 */
  dispose(): void {
    this.clear();
    for (const sample of this.samples) {
      for (const layer of sample.layers) layer.dispose();
      sample.layers.length = 0;
    }
  }
}
