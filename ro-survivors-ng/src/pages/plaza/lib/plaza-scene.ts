import * as THREE from 'three';
import {
  SpriteBillboard,
  TerrainRenderer,
  WorldRenderer,
  spriteFrameRect,
  type CameraState,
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

/** 找出動作的第一個影格矩形（缺省 idle）。 */
export function firstFrame(asset: SpriteAsset): ReturnType<typeof spriteFrameRect> | undefined {
  const data: SpriteData = asset.data;
  const action = data.actions['idle'] ?? Object.values(data.actions)[0];
  const dirs = action?.dirs[0];
  const entry = dirs?.[0];
  const frameIndex = Array.isArray(entry) ? (entry[0] ?? 0) : (entry ?? 0);
  const frame = data.frames[frameIndex];
  return frame ? spriteFrameRect(frame) : undefined;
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

    // 玩家精靈平面（先放空，sprite 載入後更新）。
    const body = manifest.characters.bodies[playerLook.bodyKey]?.[playerLook.gender];
    this.playerBillboard = new SpriteBillboard(document.createElement('canvas'));
    this.playerBillboard.object3d.visible = false;
    this.world.sceneRef.add(this.playerBillboard.object3d);
    if (body) {
      void loadSpriteAsset(body.json).then((asset) => this.applySprite(this.playerBillboard, asset));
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
        void loadSpriteAsset(spritePath).then((asset) => this.applySprite(billboard, asset));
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

  /** 依玩家位置與鏡頭角渲染一幀。 */
  render(player: PlazaPoint, camera: CameraState): void {
    if (this.disposed) return;
    const ground = this.terrain?.heightAt(player.x, player.y) ?? 0;
    this.playerBillboard.object3d.position.set(player.x, ground, player.y);
    this.world.setCamera({ ...camera, targetX: player.x, targetY: player.y });
    for (const billboard of this.npcBillboards.values()) {
      const pos = billboard.object3d.position;
      pos.y = this.terrain?.heightAt(pos.x, pos.z) ?? 0;
      billboard.faceCamera(this.world.cameraRef);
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

  private applySprite(billboard: SpriteBillboard, asset: SpriteAsset): void {
    if (this.disposed) return;
    const frame = firstFrame(asset);
    if (!frame) return;
    billboard.setTexture(asset.image);
    billboard.setFrame(frame);
    billboard.object3d.visible = true;
    // 依精靈高度把錨點放到腳底。
    const height = frame.h / MAP_PIXELS_PER_CELL;
    billboard.object3d.scale.set(frame.w / MAP_PIXELS_PER_CELL, height, 1);
    billboard.object3d.position.y = 0;
  }
}
