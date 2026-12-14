import { paperdollAnimationFrame, paperdollDirection, PAPERDOLL_WALK_CYCLE_MS } from '../../sprites/paperdoll-animation';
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
  const LOCK_SEGMENTS = 72;
  const UNLOCK_MS = 420;

  /** 讓沉船的傳送陣共用材質，並沿用 Lain 的既有紙娃娃素材。 */
  class SunkenStoryView implements StageView {
    private readonly group = new THREE.Group();
    private readonly innerGeometry = new THREE.CylinderGeometry(35, 26, 109, 24, 1, true);
    private readonly outerGeometry = new THREE.CylinderGeometry(48, 42, 83, 24, 1, true);
    private readonly innerMaterial = this.portalMaterial(0xb2d9ff);
    private readonly outerMaterial = this.portalMaterial(0xffffff);
    private readonly floorRing = new THREE.RingGeometry(39, 50, 48);
    private readonly floorBlue = new THREE.MeshBasicMaterial({ color: 0x56dcff, side: THREE.DoubleSide });
    private readonly gold = new THREE.MeshBasicMaterial({ color: 0xffdb52, side: THREE.DoubleSide });
    private readonly arrow = new THREE.ShapeGeometry(new THREE.Shape([
      new THREE.Vector2(-19, -13), new THREE.Vector2(0, 1), new THREE.Vector2(19, -13),
      new THREE.Vector2(19, 0), new THREE.Vector2(0, 15), new THREE.Vector2(-19, 0),
    ]));
    private readonly lockRing = new THREE.Mesh(
      new THREE.RingGeometry(31, 39, LOCK_SEGMENTS, 1, Math.PI / 2),
      new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    );
    private lastUnlock?: StoryFrame['unlockedMechanism'];
    private unlockMs = 0;
    private readonly arrows: THREE.Mesh[] = [];
    private readonly portals: THREE.Group[] = [];
    private readonly floors: THREE.Mesh[] = [];
    private readonly guide: SpriteBillboard[] = [];
    private guideAppearance?: BattlePlayerAppearance;
    private texture?: THREE.Texture;
    private elapsedMs = 0;
    private disposed = false;
    private loading = false;

    /** 將資源範圍綁定至目前場景。一般沉船沒有劇情影格時不載入素材。 */
    constructor(private readonly host: StageViewHost) {
      this.lockRing.visible = false;
      this.lockRing.name = 'mechanism-ring';
      this.lockRing.rotation.x = -Math.PI / 2;
      this.lockRing.renderOrder = 1;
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
      this.renderMechanism(frame, deltaMs);
      this.renderRoute(frame.guidance ?? []);
      const points = frame.portals;
      for (const [index, point] of points.entries()) {
        const portal = this.portals[index] ?? this.createPortal();
        // 傳送門屬於導引資訊，貼圖失敗或關閉特效時仍須能辨認入口。
        portal.visible = true;
        const end = frame.guidance?.at(-1);
        const next = end && end.x === point.x && end.y === point.y;
        this.floors[index]!.material = next ? this.gold : this.floorBlue;
        portal.position.set(point.x, this.host.heightAt(point.x, point.y) + 3, point.y);
      }
      for (const portal of this.portals.slice(points.length)) portal.visible = false;
      const phase = (this.elapsedMs % PORTAL_CYCLE_MS) / PORTAL_CYCLE_MS;
      this.outerMaterial.opacity = (this.texture ? opacity : 0.24) * (0.44 + 0.15 * Math.sin(phase * Math.PI * 2));
      this.innerMaterial.opacity = (this.texture ? opacity : 0.24) * (0.38 + 0.12 * Math.cos(phase * Math.PI * 2));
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
      this.lockRing.geometry.dispose();
      this.lockRing.material.dispose();
      this.floorRing.dispose();
      this.floorBlue.dispose();
      this.gold.dispose();
      this.arrow.dispose();
      this.texture?.dispose();
      this.group.removeFromParent();
    }

    /** 金色內圈依實際解鎖進度填滿，只有完成時才播一次綠色光環。 */
    private renderMechanism(frame: StoryFrame, deltaMs: number): void {
      const unlocked = frame.unlockedMechanism;
      if (unlocked?.x !== this.lastUnlock?.x || unlocked?.y !== this.lastUnlock?.y) {
        this.lastUnlock = unlocked;
        this.unlockMs = unlocked ? UNLOCK_MS : 0;
      }
      const ring = this.lockRing;
      const point = frame.mechanism ?? (this.unlockMs > 0 ? unlocked : undefined);
      ring.visible = !!point;
      if (!point) return;
      if (!ring.parent) this.group.add(ring);
      const remaining = this.unlockMs / UNLOCK_MS;
      const progress = frame.mechanism?.progress ?? 1;
      ring.position.set(point.x, this.host.heightAt(point.x, point.y) + 5, point.y);
      ring.material.color.setHex(frame.mechanism ? 0xffc239 : 0x61ffad);
      ring.material.opacity = frame.mechanism ? 1 : remaining;
      ring.scale.setScalar(frame.mechanism ? 1 : 1 + (1 - remaining) * 0.85);
      ring.geometry.setDrawRange(0, 6 * Math.ceil(LOCK_SEGMENTS * progress));
      this.unlockMs = Math.max(0, this.unlockMs - deltaMs);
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
      const floor = new THREE.Mesh(this.floorRing, this.floorBlue);
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = 1;
      this.floors.push(floor);
      portal.add(outer, inner, floor);
      this.group.add(portal);
      this.portals.push(portal);
      return portal;
    }

    /** 在玩家前方沿折線放置箭頭。短路段的剩餘間距帶到下一段，避免轉角堆疊。 */
    private renderRoute(route: NonNullable<StoryFrame['guidance']>): void {
      let used = 0;
      let offset = 95 + (this.elapsedMs % 1000) * 0.022;
      for (let i = 1; i < route.length && used < 5; i++) {
        const start = route[i - 1]!;
        const end = route[i]!;
        const dx = end.x - start.x;
        const dy = end.y - start.y;
        const length = Math.hypot(dx, dy);
        for (; offset < length && used < 5; offset += 72) {
          let marker = this.arrows[used];
          if (!marker) {
            marker = new THREE.Mesh(this.arrow, this.gold);
            this.group.add(marker);
            this.arrows.push(marker);
          }
          const x = start.x + dx * offset / length;
          const y = start.y + dy * offset / length;
          marker.visible = true;
          marker.rotation.set(-Math.PI / 2, 0, Math.atan2(-dx, -dy));
          marker.position.set(x, this.host.heightAt(x, y) + 6, y);
          used++;
        }
        offset -= length;
      }
      for (; used < this.arrows.length; used++) this.arrows[used]!.visible = false;
    }

    /** 使用和玩家相同的八方向行走週期，讓轉向與鏡頭一致。 */
    private renderGuide(frame: StoryFrame | undefined, camera: THREE.Camera): void {
      const actor = frame?.actors.find(({ id }) => id === 'lain');
      const appearance = this.guideAppearance;
      if (!actor || !appearance) {
        for (const billboard of this.guide) billboard.object3d.visible = false;
        return;
      }
      const { body, head, equipment } = appearance;
      const action = actor.action === 'walk' ? 'walk' : 'idle';
      const direction = paperdollDirection(actor.facingX, actor.facingY, this.host.cameraYaw?.());
      const tick = paperdollAnimationFrame(body.data, action, direction, actor.actionMs,
        action === 'walk' ? PAPERDOLL_WALK_CYCLE_MS : undefined);
      const layers = composePaperdollLayers(body, head, equipment, action, direction, tick);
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
