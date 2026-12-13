import { composePaperdollLayers } from '../../sprites/paperdoll-layers';
import * as THREE from 'three';
import type { StageView, StageViewHost } from '../stage-view';
import type { StoryFrame } from '@game/presentation';
import type { BattlePlayerAppearance } from '../../sprites/battle-player-visuals';
import { paperdollFrameRect } from '../../sprites/paperdoll-billboard';
import { SpriteBillboard } from '../../sprites/sprite-billboard';
import type { BattleRenderServices } from '../../scene/battle-render-services';

/** 綁定沉船演出的畫面依賴。各場景分別建立及釋放實例。 */
export function bindStoryView(services: BattleRenderServices) {
  const { resolveManifestFxTextureUrl } = services;

  const LAIN_LOOK = { gender: 'f', hair: 17, hairColor: 1, cloth: 2 } as const;
  const PORTAL_CYCLE_MS = 1400;

  /** 讓沉船的傳送陣共用材質，並沿用 Lain 的既有紙娃娃素材。 */
  class SunkenStoryView implements StageView {
    private readonly group = new THREE.Group();
    private readonly innerGeometry = new THREE.CylinderGeometry(35, 26, 109, 24, 1, true);
    private readonly outerGeometry = new THREE.CylinderGeometry(48, 42, 83, 24, 1, true);
    private readonly innerMaterial = this.portalMaterial(0xb2d9ff);
    private readonly outerMaterial = this.portalMaterial(0xffffff);
    private readonly portals: THREE.Group[] = [];
    private readonly guide: SpriteBillboard[] = [];
    private guideAppearance?: BattlePlayerAppearance;
    private texture?: THREE.Texture;
    private elapsedMs = 0;
    private disposed = false;
    private loading = false;

    /** 將資源範圍綁定至目前場景。一般沉船沒有劇情影格時不載入素材。 */
    constructor(private readonly host: StageViewHost) {
      host.scene.add(this.group);
    }

    /** 遇到第一個沉船劇情影格才載入素材，並釋放卸載後到達的貼圖。 */
    private loadAssets(): void {
      this.loading = true;
      const url = resolveManifestFxTextureUrl(this.host.manifest, 'tex_ring_blue');
      if (url) {
        void new THREE.TextureLoader().loadAsync(url).then((texture) => {
          if (this.disposed) {
            texture.dispose();
            return;
          }
          texture.colorSpace = THREE.SRGBColorSpace;
          this.texture = texture;
          for (const material of [this.innerMaterial, this.outerMaterial]) {
            material.map = texture;
            material.needsUpdate = true;
          }
        }).catch(() => undefined);
      }
      void this.host.loadPaperdoll(LAIN_LOOK, { bodyKey: 'gunslinger', gender: 'f', weapon: 13101 }).then((appearance) => {
        if (!this.disposed && appearance) this.guideAppearance = appearance;
      }).catch(() => undefined);
    }

    /** 沉船視覺由劇情影格驅動，戰鬥事件仍交由共用視覺處理。 */
    handleEvent(): boolean { return false; }

    /** 更新目前可用的傳送陣及引導 NPC。 */
    render(frame: StoryFrame | undefined, camera: THREE.Camera, opacity: number, deltaMs: number): void {
      if (!frame?.portals || this.disposed) return;
      if (!this.loading) this.loadAssets();
      this.elapsedMs += deltaMs;
      const points = frame.portals;
      for (const [index, point] of points.entries()) {
        const portal = this.portals[index] ?? this.createPortal();
        portal.visible = this.texture !== undefined && opacity > 0;
        portal.position.set(point.x, this.host.heightAt(point.x, point.y) + 3, point.y);
      }
      for (const portal of this.portals.slice(points.length)) portal.visible = false;
      const phase = (this.elapsedMs % PORTAL_CYCLE_MS) / PORTAL_CYCLE_MS;
      this.outerMaterial.opacity = opacity * (0.44 + 0.15 * Math.sin(phase * Math.PI * 2));
      this.innerMaterial.opacity = opacity * (0.38 + 0.12 * Math.cos(phase * Math.PI * 2));
      for (const portal of this.portals) {
        portal.children[0]!.rotation.y = phase * Math.PI * 2;
        portal.children[1]!.rotation.y = -phase * Math.PI * 2;
      }
      this.renderGuide(frame, camera);
    }

    /** 卸載關卡時釋放本場次建立的網格、材質與貼圖。 */
    dispose(): void {
      if (this.disposed) return;
      this.disposed = true;
      for (const billboard of this.guide) billboard.dispose();
      for (const geometry of [this.innerGeometry, this.outerGeometry]) geometry.dispose();
      for (const material of [this.innerMaterial, this.outerMaterial]) material.dispose();
      this.texture?.dispose();
      this.group.removeFromParent();
    }

    /** 混合傳送陣的光紋，並由地形遮擋洞口後方的部分。 */
    private portalMaterial(color: number): THREE.MeshBasicMaterial {
      return new THREE.MeshBasicMaterial({
        color, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      });
    }

    /** 以共用網格與材質建立一個傳送入口的雙層光紋。 */
    private createPortal(): THREE.Group {
      const portal = new THREE.Group();
      const outer = new THREE.Mesh(this.outerGeometry, this.outerMaterial);
      const inner = new THREE.Mesh(this.innerGeometry, this.innerMaterial);
      outer.position.y = 41.5;
      inner.position.y = 54.5;
      portal.add(outer, inner);
      this.group.add(portal);
      this.portals.push(portal);
      return portal;
    }

    /** 讓 Lain 的紙娃娃跟隨關卡指定的座標。 */
    private renderGuide(frame: StoryFrame | undefined, camera: THREE.Camera): void {
      const actor = frame?.actors.find(({ id }) => id === 'lain');
      const appearance = this.guideAppearance;
      if (!actor || !appearance) {
        for (const billboard of this.guide) billboard.object3d.visible = false;
        return;
      }
      const { body, head, equipment } = appearance;
      const layers = composePaperdollLayers(body, head, equipment, 'idle', 0, 0);
      const ground = this.host.heightAt(actor.x, actor.y);
      layers.forEach(({ asset, entry, dx, dy }, index) => {
        const source = asset.data.frames[entry[0]];
        if (!source) return;
        let billboard = this.guide[index];
        if (!billboard) {
          billboard = new SpriteBillboard(asset.image);
          this.guide[index] = billboard;
          this.group.add(billboard.object3d);
        }
        billboard.setTexture(asset.image);
        billboard.setFrame(paperdollFrameRect(source, dx, dy));
        billboard.object3d.visible = true;
        billboard.object3d.renderOrder = 3 + index;
        billboard.object3d.position.set(actor.x, ground + 2, actor.y);
        billboard.faceCamera(camera);
      });
      for (const billboard of this.guide.slice(layers.length)) billboard.object3d.visible = false;
    }
  }

  return { SunkenStoryView };
}
