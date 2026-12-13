import * as THREE from 'three';
import type { TerrainFirePoint } from '../../terrain/terrain';
import type { AssetManifest } from '../../resources/manifest.types';
import type { BattleRenderServices } from '../../scene/battle-render-services';

/** 綁定火把的畫面依賴。各場景分別建立及釋放實例。 */
export function bindMapTorchVisuals(services: BattleRenderServices) {
  const { resolveManifestFxTextureUrl } = services;

  const TORCH_RANGE = 1700;
  const FRAME_MS = 65;
  const LAYERS = [
    { frameOffset: 0, width: 0.5, height: 0.5 },
    { frameOffset: 6, width: 0.4, height: 0.45 },
  ] as const;

  /** 單個火點的動畫相位及面向鏡頭的兩層火焰。 */
  interface TorchView {
    readonly phaseMs: number;
    readonly layers: readonly THREE.Sprite[];
  }

  /** 原作 `updateMapFires` 與 `GJ(.5)`。火炬是投影到畫面的加色特效。 */
  class MapTorchVisuals {
    private readonly textures: THREE.Texture[];
    private readonly torches = new Map<number, TorchView>();
    private readonly viewPoint = new THREE.Vector3();
    private elapsedMs = 0;

    /** 載入素材索引中存在的火焰畫格。 */
    constructor(
      private readonly group: THREE.Group,
      manifest: AssetManifest,
      private readonly groundAt: (x: number, y: number) => number,
    ) {
      const loader = new THREE.TextureLoader();
      this.textures = Array.from({ length: 13 }, (_, index) =>
        resolveManifestFxTextureUrl(manifest, `tex_torch${index + 1}`),
      ).flatMap((url) => {
        if (!url) return [];
        const texture = loader.load(url);
        texture.colorSpace = THREE.SRGBColorSpace;
        return [texture];
      });
    }

    /** 依距離與透視投影更新可見火點。 */
    render(
      points: readonly TerrainFirePoint[],
      player: Pick<TerrainFirePoint, 'x' | 'y'>,
      camera: THREE.Camera,
      deltaMs: number,
      opacity: number,
    ): void {
      this.elapsedMs += deltaMs;
      if (!this.textures.length) return;
      for (const [index, point] of points.entries()) {
        if (opacity <= 0 || Math.hypot(point.x - player.x, point.y - player.y) >= TORCH_RANGE) {
          this.remove(index);
          continue;
        }
        const view = this.torches.get(index) ?? this.add(index);
        const age = this.elapsedMs + view.phaseMs;
        const ground = this.groundAt(point.x, point.y);
        const lift = ground + point.h;
        const groundDepth = this.depth(point, ground, camera);
        const liftDepth = this.depth(point, lift, camera);
        // 原作投影使用火焰高度，畫面尺寸則取地面的透視比例。
        const size = groundDepth > 1 && liftDepth > 1 ? liftDepth / groundDepth : 0;
        for (const [layerIndex, sprite] of view.layers.entries()) {
          const layer = LAYERS[layerIndex]!;
          const texture = this.textures[(Math.floor(age / FRAME_MS) + layer.frameOffset) % this.textures.length]!;
          const image = texture.image as HTMLImageElement | undefined;
          sprite.visible = size > 0 && !!image?.width && !!image.height;
          if (!sprite.visible || !image) continue;
          sprite.position.set(point.x, lift, point.y);
          sprite.scale.set(image.width * size * layer.width, image.height * size * layer.height, 1);
          if (!sprite.material.map) sprite.material.needsUpdate = true;
          sprite.material.map = texture;
          sprite.material.opacity = opacity * (layerIndex ? 0.7 : 0.88 + 0.12 * Math.sin(age / 95));
        }
      }
      for (const index of this.torches.keys()) {
        if (index >= points.length) this.remove(index);
      }
    }

    /** 清除全部火點與紋理。 */
    dispose(): void {
      for (const index of this.torches.keys()) this.remove(index);
      for (const texture of this.textures.splice(0)) texture.dispose();
    }

    /** 為新進入視野的火點建立兩層精靈。 */
    private add(index: number): TorchView {
      const layers = LAYERS.map(() => {
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
          transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false,
        }));
        sprite.center.set(0.5, 1 - 0.84);
        sprite.renderOrder = 8;
        sprite.name = 'map-torch';
        this.group.add(sprite);
        return sprite;
      });
      // 依火炬索引錯開播放，避免使用戰鬥亂數。
      const view = { phaseMs: (index * 137) % 2000 - this.elapsedMs, layers };
      this.torches.set(index, view);
      return view;
    }

    /** 回收已離開視野的火焰材質。 */
    private remove(index: number): void {
      const view = this.torches.get(index);
      if (!view) return;
      for (const sprite of view.layers) {
        sprite.removeFromParent();
        sprite.material.dispose();
      }
      this.torches.delete(index);
    }

    /** 以相機座標量測指定高度的投影深度。 */
    private depth(point: TerrainFirePoint, height: number, camera: THREE.Camera): number {
      return -this.viewPoint.set(point.x, height, point.y).applyMatrix4(camera.matrixWorldInverse).z;
    }
  }

  return { MapTorchVisuals };
}
