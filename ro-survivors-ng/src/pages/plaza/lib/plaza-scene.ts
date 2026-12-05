import * as THREE from 'three';
import {
  SpriteBillboard,
  TerrainRenderer,
  WorldRenderer,
  spriteFrameRect,
  type CameraState,
  type SpriteFrameRect,
} from '@shared/lib/world-renderer';
import {
  composePaperdollLayers,
  getSpriteFrameEntry,
  loadPaperdollEquipment,
  loadSpriteAsset,
  resolveManifestMapUrl,
  type AssetManifest,
  type PaperdollEquipmentAssets,
  type PaperdollEquipmentLook,
  type SpriteAsset,
} from '@shared/lib/assets';
import type { CharacterLook } from '@entities/character';
import { PLAZA_MAP_ID, type PlazaNpc } from '../model/npc-registry';
import type { PlazaPoint } from '../model/town-engine';

const WORLD_WIDTH = 4096;
const WORLD_HEIGHT = 4096;

/** 依動作、方向與影格計數取出精靈影格矩形（使用原作紙娃娃動作表 getSpriteFrameEntry）。 */
export function spriteFrame(
  asset: SpriteAsset,
  action: string,
  direction: number,
  tick: number,
): SpriteFrameRect | undefined {
  const entry = getSpriteFrameEntry(asset.data, action, direction, tick);
  if (!entry) return undefined;
  const frame = asset.data.frames[entry[0]];
  return frame ? spriteFrameRect(frame) : undefined;
}

/** 由移動向量求八方向索引（原作 pU 方向表：0=南、2=西、4=北、6=東）。 */
export function directionFromMove(moveX: number, moveY: number): number {
  if (moveX === 0 && moveY === 0) return 0;
  const angle = Math.atan2(moveY, moveX);
  const octant = Math.round(angle / (Math.PI / 4));
  const table = [6, 7, 0, 1, 2, 3, 4, 5];
  return table[((octant % 8) + 8) % 8];
}

/**
 * 廣場 Three.js 場景：地圖地形、角色與 NPC 的面向鏡頭精靈、鏡頭。
 * 純 TypeScript，在 Angular change detection 之外執行。
 */
export class PlazaScene {
  private readonly world: WorldRenderer;
  private terrain: TerrainRenderer | null = null;
  private readonly playerLayers: SpriteBillboard[] = [];
  private readonly petBillboard = new SpriteBillboard(document.createElement('canvas'));
  private readonly npcBillboards = new Map<string, SpriteBillboard>();
  private appearance?: { body: SpriteAsset; head?: SpriteAsset; equipment?: PaperdollEquipmentAssets; pet?: SpriteAsset };
  private lookKey = '';
  private lookRevision = 0;
  private lastTime = 0;
  private disposed = false;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly manifest: AssetManifest,
    npcs: readonly PlazaNpc[],
  ) {
    this.world = new WorldRenderer(canvas);
    this.world.sceneRef.add(new THREE.AmbientLight(0xffffff, 0.85));
    const sun = new THREE.DirectionalLight(0xffffff, 0.6);
    sun.position.set(400, 800, 300);
    this.world.sceneRef.add(sun);

    const mapUrl = resolveManifestMapUrl(manifest, PLAZA_MAP_ID) ?? `maps/${PLAZA_MAP_ID}/map.json`;
    const mapRoot = mapUrl.slice(0, mapUrl.lastIndexOf('/') + 1);
    this.terrain = new TerrainRenderer(this.world.sceneRef, {
      mapRoot,
      worldWidth: WORLD_WIDTH,
      worldHeight: WORLD_HEIGHT,
    });

    this.petBillboard.object3d.visible = false;
    this.world.sceneRef.add(this.petBillboard.object3d);
    for (const npc of npcs) {
      const spritePath = manifest.sprites[npc.spriteId];
      const billboard = new SpriteBillboard(document.createElement('canvas'));
      billboard.object3d.visible = false;
      const anchor = this.roToWorld(npc.roX, npc.roZ);
      billboard.object3d.position.set(anchor.x, 0, anchor.y);
      this.world.sceneRef.add(billboard.object3d);
      this.npcBillboards.set(npc.id, billboard);
      if (spritePath) {
        void loadSpriteAsset(spritePath).then((asset) => {
          if (this.disposed) return;
          const frame = spriteFrame(asset, 'idle', npc.direction, 0);
          this.applyFrame(billboard, asset, frame);
        }).catch(() => undefined);
      }
    }
  }

  get ready(): Promise<void> {
    return this.terrain?.ready ?? Promise.resolve();
  }

  get minimap(): HTMLCanvasElement | null {
    return this.terrain?.minimap ?? null;
  }

  async setPlayerLook(look: CharacterLook, parts: PaperdollEquipmentLook, petId?: string): Promise<void> {
    const { gender, hair, hairColor, cloth } = look;
    const key = JSON.stringify([look, parts, petId]);
    if (this.lookKey === key) return;
    this.lookKey = key;
    const revision = ++this.lookRevision;
    const body = this.manifest.characters.bodies[parts.bodyKey]?.[gender];
    if (!body) return;
    const head = this.manifest.characters.heads[gender]?.[hair];
    const pet = petId ? this.manifest.sprites[petId] : undefined;
    const optionalSprite = (path?: string, palette = 0) =>
      path ? loadSpriteAsset(path, palette).catch(() => undefined) : undefined;
    try {
      const [bodyAsset, headAsset, equipment, petAsset] = await Promise.all([
        loadSpriteAsset(body.json, cloth),
        optionalSprite(head?.json, hairColor),
        loadPaperdollEquipment(this.manifest, parts).catch(() => undefined),
        optionalSprite(pet),
      ]);
      if (!this.disposed && revision === this.lookRevision) {
        this.appearance = { body: bodyAsset, head: headAsset, equipment, pet: petAsset };
      }
    } catch {
      if (revision === this.lookRevision) this.lookKey = '';
    }
  }

  /** 世界座標是否可行走（地形碰撞查詢）。 */
  terrainWalkable(x: number, y: number): boolean {
    return this.terrain?.isWalkable(x, y) ?? true;
  }

  /** 依玩家位置、鏡頭與動作渲染一幀。 */
  render(
    player: PlazaPoint,
    camera: CameraState,
    pose: { moving: boolean; direction: number },
  ): void {
    if (this.disposed) return;
    const now = performance.now();
    const dtSec = this.lastTime ? Math.min(0.1, (now - this.lastTime) / 1000) : 0;
    this.lastTime = now;
    this.terrain?.update(dtSec);

    const ground = this.terrain?.heightAt(player.x, player.y) ?? 0;
    this.world.setCamera({
      ...camera,
      targetX: player.x,
      targetY: player.y,
      groundY: ground,
    });
    for (const billboard of this.npcBillboards.values()) {
      const pos = billboard.object3d.position;
      pos.y = this.terrain?.heightAt(pos.x, pos.z) ?? 0;
      billboard.faceCamera(this.world.cameraRef);
    }
    this.renderPlayer(player, ground, pose, now);
    this.world.render();
  }

  private renderPlayer(player: PlazaPoint, ground: number, pose: { moving: boolean; direction: number }, now: number): void {
    const appearance = this.appearance;
    if (!appearance) return;
    const { body, head, equipment, pet } = appearance;
    const action = pose.moving ? 'walk' : equipment?.weapon || equipment?.shield ? 'ready' : 'idle';
    const tick = pose.moving ? Math.floor(now / 150) : 0;
    const layers = composePaperdollLayers(body, head, equipment, action, pose.direction, tick);
    for (let i = 0; i < layers.length; i++) {
      const { asset, entry, dx, dy } = layers[i];
      const frame = spriteFrameRect(asset.data.frames[entry[0]]);
      let billboard = this.playerLayers[i];
      if (!billboard) {
        billboard = new SpriteBillboard(document.createElement('canvas'));
        this.world.sceneRef.add(billboard.object3d);
        this.playerLayers[i] = billboard;
      }
      billboard.object3d.renderOrder = 3 + i;
      billboard.object3d.position.set(player.x, ground, player.y);
      billboard.faceCamera(this.world.cameraRef);
      this.applyFrame(billboard, asset, { ...frame, originX: frame.originX - dx, originY: frame.originY - dy });
    }
    for (const billboard of this.playerLayers.slice(layers.length)) billboard.object3d.visible = false;
    this.petBillboard.object3d.visible = false;
    if (pet) {
      const x = player.x + 32;
      const y = player.y + 24;
      this.petBillboard.object3d.position.set(x, this.terrain?.heightAt(x, y) ?? ground, y);
      this.petBillboard.faceCamera(this.world.cameraRef);
      this.applyFrame(this.petBillboard, pet, spriteFrame(pet, pose.moving ? 'walk' : 'idle', pose.direction, tick));
    }
  }

  resize(width: number, height: number): void {
    this.world.resize(width, height);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const billboard of this.npcBillboards.values()) billboard.dispose();
    for (const billboard of this.playerLayers) billboard.dispose();
    this.petBillboard.dispose();
    this.terrain?.dispose();
    this.world.dispose();
  }

  private roToWorld(roX: number, roZ: number): { x: number; y: number } {
    return { x: WORLD_WIDTH / 2 + roX, y: WORLD_HEIGHT / 2 + roZ };
  }

  private applyFrame(
    billboard: SpriteBillboard,
    asset: SpriteAsset,
    frame: SpriteFrameRect | undefined,
  ): void {
    if (!frame) return;
    billboard.setTexture(asset.image);
    billboard.setFrame(frame);
    billboard.object3d.visible = true;
  }
}
