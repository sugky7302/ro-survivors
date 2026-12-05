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
  loadSpriteAsset,
  resolveManifestMapUrl,
  type AssetManifest,
  type CharacterGender,
  type SpriteAsset,
  type SpriteData,
} from '@shared/lib/assets';
import { PLAZA_MAP_ID, type PlazaNpc } from '../model/npc-registry';
import type { PlazaPoint } from '../model/town-engine';

const MAP_PIXELS_PER_CELL = 64;
const WORLD_WIDTH = 4096;
const WORLD_HEIGHT = 4096;

/** 依動作、方向與影格計數取出精靈影格矩形（缺省回 idle 首幀）。 */
export function spriteFrame(
  asset: SpriteAsset,
  action: string,
  direction: number,
  tick: number,
): SpriteFrameRect | undefined {
  const data: SpriteData = asset.data;
  const animation = data.actions[action] ?? data.actions['idle'] ?? Object.values(data.actions)[0];
  if (!animation) return undefined;
  const dirs = animation.dirs;
  const sequence = dirs[((direction % dirs.length) + dirs.length) % dirs.length] ?? dirs[0];
  if (!sequence?.length) return undefined;
  const entry = sequence[tick % sequence.length];
  const frameIndex = Array.isArray(entry) ? (entry[0] ?? 0) : (entry ?? 0);
  const frame = data.frames[frameIndex];
  return frame ? spriteFrameRect(frame) : undefined;
}

/** 由移動向量求八方向索引（原作 pU 方向表）。 */
export function directionFromMove(moveX: number, moveY: number): number {
  if (moveX === 0 && moveY === 0) return 0;
  const angle = Math.atan2(moveY, moveX);
  const octant = Math.round(angle / (Math.PI / 4));
  const table = [2, 1, 0, 7, 6, 5, 4, 3];
  return table[((octant % 8) + 8) % 8];
}

/**
 * 廣場 Three.js 場景：地圖地形、角色與 NPC 的面向鏡頭精靈、鏡頭。
 * 純 TypeScript，在 Angular change detection 之外執行。
 */
export class PlazaScene {
  private readonly world: WorldRenderer;
  private terrain: TerrainRenderer | null = null;
  private readonly playerBillboard: SpriteBillboard;
  private readonly npcBillboards = new Map<string, SpriteBillboard>();
  private readonly npcAssets = new Map<string, SpriteAsset>();
  private playerAsset: SpriteAsset | null = null;
  private playerFrame: SpriteFrameRect | undefined;
  private lastTime = 0;
  private disposed = false;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly manifest: AssetManifest,
    npcs: readonly PlazaNpc[],
    playerLook: { bodyKey: string; gender: CharacterGender },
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

    const body = manifest.characters.bodies[playerLook.bodyKey]?.[playerLook.gender];
    this.playerBillboard = new SpriteBillboard(document.createElement('canvas'));
    this.playerBillboard.object3d.visible = false;
    this.world.sceneRef.add(this.playerBillboard.object3d);
    if (body) {
      void loadSpriteAsset(body.json).then((asset) => {
        if (this.disposed) return;
        this.playerAsset = asset;
        this.playerFrame = spriteFrame(asset, 'idle', 0, 0);
        this.applyFrame(this.playerBillboard, asset, this.playerFrame);
      });
    }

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
          this.npcAssets.set(npc.id, asset);
          const frame = spriteFrame(asset, 'idle', npc.direction, 0);
          this.applyFrame(billboard, asset, frame);
        });
      }
    }
  }

  get ready(): Promise<void> {
    return this.terrain?.ready ?? Promise.resolve();
  }

  get minimap(): HTMLCanvasElement | null {
    return this.terrain?.minimap ?? null;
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
    this.playerBillboard.object3d.position.set(player.x, ground, player.y);

    // 行走與方向動畫：移動時播 walk，否則 idle。
    if (this.playerAsset && this.playerFrame) {
      const action = pose.moving ? 'walk' : 'idle';
      const tick = pose.moving ? Math.floor(now / 150) : 0;
      this.playerFrame = spriteFrame(this.playerAsset, action, pose.direction, tick) ?? this.playerFrame;
      this.applyFrame(this.playerBillboard, this.playerAsset, this.playerFrame);
    }

    this.world.setCamera({
      ...camera,
      targetX: player.x,
      targetY: player.y,
      groundY: ground,
    });
    for (const [npcId, billboard] of this.npcBillboards) {
      const pos = billboard.object3d.position;
      pos.y = this.terrain?.heightAt(pos.x, pos.z) ?? 0;
      billboard.faceCamera(this.world.cameraRef);
      void npcId;
    }
    this.playerBillboard.faceCamera(this.world.cameraRef);
    this.world.render();
  }

  resize(width: number, height: number): void {
    this.world.resize(width, height);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const billboard of this.npcBillboards.values()) billboard.dispose();
    this.playerBillboard.dispose();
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
    billboard.object3d.scale.set(frame.w / MAP_PIXELS_PER_CELL, frame.h / MAP_PIXELS_PER_CELL, 1);
    billboard.object3d.visible = true;
  }
}
