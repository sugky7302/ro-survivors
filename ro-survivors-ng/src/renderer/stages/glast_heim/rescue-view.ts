import * as THREE from 'three';
import type { StoryFrame } from '@game/presentation';
import type { BattleRenderServices } from '../../scene/battle-render-services';
import { SpriteBillboard, spriteFrameRect } from '../../sprites/sprite-billboard';
import { TerrainRenderer, CELL_SIZE } from '../../terrain/terrain';
import { TerrainResources } from '../../resources/terrain-resources';
import type { StageView, StageViewHost } from '../stage-view';

/** 囚車與地形共用交錯的 xyzuv 頂點格式。第三組模型以車門鉸鏈為原點。 */
interface WagonModel {
  textures: string[];
  models: { meshes: { tex: number; offset: number; count: number }[] }[];
}

const scale = CELL_SIZE / 10;

/** 僅救援載入囚車及公主。決鬥期間預載王座廳，尾聲才切換背景。 */
export class GlastRescueView implements StageView {
  private readonly wagon = new THREE.Group();
  private readonly door = new THREE.Group();
  private readonly resources = new TerrainResources();
  private readonly ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 64),
    new THREE.MeshBasicMaterial({ color: 0x61e0ff, transparent: true, depthTest: false, depthWrite: false }));
  private readonly hall = new THREE.Scene();
  private terrain?: TerrainRenderer;
  private ready = false;
  private princess?: SpriteBillboard;
  private loading = false;
  private disposed = false;

  /** 保持所有演出物件隱藏，直到收到第一幀救援資料。 */
  constructor(private readonly host: StageViewHost, private readonly services: BattleRenderServices) {
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.renderOrder = 10;
    this.wagon.scale.setScalar(scale);
    this.door.position.set(12.5, 0, 7);
    this.wagon.add(this.door);
    this.ring.visible = this.wagon.visible = this.hall.visible = false;
    host.scene.add(this.ring, this.wagon, this.hall);
  }

  /** 素材可在離場後才到達。只在場景存活時建立顯示物件。 */
  private async loadPrincess(): Promise<void> {
    const path = this.services.resolveManifestSpritePath(this.host.manifest, 'npc_princess');
    if (!path) return;
    const { image, data } = await this.services.loadSpriteAsset(path);
    if (this.disposed) return;
    this.princess = new SpriteBillboard(image);
    this.princess.setTexture(image);
    this.princess.setFrame(spriteFrameRect(data.frames[0]));
    this.princess.object3d.visible = false;
    this.host.scene.add(this.princess.object3d);
  }

  /** 從墓地同一素材根目錄讀取道具，車體、牢籠與車門共用貼圖。 */
  private async loadWagon(): Promise<void> {
    const [model, binary]: [WagonModel, ArrayBuffer] = await Promise.all([
      fetch('assets/props/glast-wagon/models.json').then(response => response.json()),
      fetch('assets/props/glast-wagon/models.bin').then(response => response.arrayBuffer()),
    ]);
    if (this.disposed) return;
    const loader = new THREE.ImageLoader();
    const images = await Promise.all(model.textures.map(file => loader.loadAsync('assets/props/glast-wagon/' + file)));
    if (this.disposed) return;
    const vertices = new Float32Array(binary);
    for (const [index, part] of model.models.entries()) {
      for (const { tex, offset, count } of part.meshes) {
        const buffer = new THREE.InterleavedBuffer(vertices.subarray(offset, offset + count * 5), 5);
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.InterleavedBufferAttribute(buffer, 3, 0));
        geometry.setAttribute('uv', new THREE.InterleavedBufferAttribute(buffer, 2, 3));
        const material = new THREE.MeshBasicMaterial({
          map: this.resources.texture(images[tex]), side: THREE.DoubleSide, alphaTest: 0.5,
        });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.scale.set(1, -1, -1);
        this.resources.mount(index === 2 ? this.door : this.wagon, mesh);
      }
    }
  }

  /** 王座廳單獨管理地形。若載入失敗仍可在原場景看完對話。 */
  private prepareHall(): void {
    const url = this.services.resolveManifestMapUrl(this.host.manifest, 'prt_throne');
    if (!url || this.terrain) return;
    this.terrain = new TerrainRenderer(this.hall, {
      mapRoot: url.slice(0, url.lastIndexOf('/') + 1), worldWidth: 172.5 * CELL_SIZE, worldHeight: 116 * CELL_SIZE,
    });
    void this.terrain.ready.then(() => { this.ready = !this.disposed; }).catch(() => undefined);
  }

  /** 戰鬥音效和傷害仍交給共用呈現層。 */
  handleEvent(): boolean { return false; }

  /** 由快照直接重建車門角度和光圈，避免續玩重播開門。 */
  render(frame: StoryFrame | undefined, camera: THREE.Camera): void {
    if (!frame || this.disposed) return;
    const { wagon, escortGate } = frame;
    if (!this.loading) {
      this.loading = true;
      void this.loadPrincess().catch(() => undefined);
      if (wagon) void this.loadWagon().catch(() => undefined);
    }
    this.wagon.visible = !!wagon;
    if (wagon) {
      this.wagon.position.set(wagon.x, this.host.heightAt(wagon.x, wagon.y), wagon.y);
      this.door.rotation.y = Math.PI * 0.57 * (1 - (1 - wagon.open) ** 2);
    } else this.prepareHall();
    this.ring.visible = !!escortGate;
    if (escortGate) {
      const { x, y, radius } = escortGate;
      this.ring.position.set(x, this.host.heightAt(x, y) + 3, y);
      this.ring.scale.setScalar(radius);
    }
    const actor = frame.actors.find(member => member.id === 'princess');
    if (this.princess) this.princess.object3d.visible = !!actor;
    if (!actor) return;
    const { x, y } = actor;
    const ground = this.host.heightAt(x, y);
    if (frame.throne && this.ready && this.terrain && !this.hall.visible) {
      const px = 72.5 * CELL_SIZE / 2;
      const py = 46.5 * CELL_SIZE / 2;
      this.hall.position.set(x - px, ground - this.terrain.heightAt(px, py), y - py);
      this.host.hideTerrain?.();
      this.hall.visible = true;
    }
    if (!this.princess) return;
    const lift = wagon ? 5.4 * scale * Math.max(0, 1 - (y - wagon.y) / 68) : 0;
    this.princess.object3d.position.set(x, ground + 2 + lift, y);
    this.princess.faceCamera(camera);
  }

  /** 釋放此局的地形、道具、光圈與精靈，保留共用素材快取。 */
  dispose(): void {
    this.disposed = true;
    this.terrain?.dispose();
    this.hall.removeFromParent();
    this.wagon.removeFromParent();
    this.resources.dispose();
    this.princess?.dispose();
    this.ring.removeFromParent();
    this.ring.geometry.dispose();
    this.ring.material.dispose();
  }
}
