import * as THREE from 'three';
import type { Point as PlazaPoint, WalkGrid } from '@engine';
import type { SpriteAsset } from '../../resources/sprite.types';
import { BILLBOARD_SCALE, SpriteBillboard, placeUprightBillboard } from '../../sprites/sprite-billboard';
import { spriteFrame } from '../../sprites/sprite-frame';
import { TerrainRenderer, roToWorld, type TerrainOptions } from '../../terrain/terrain';
import { computePlazaCameraPose, type PlazaCameraState } from '../../camera/plaza-camera';
import { projectWorldPointToScreen, type ScreenPoint } from '../../camera/plaza-labels';
import { WorldRenderer, type WorldRendererOptions } from '../world-renderer';
import { PlazaActors, applyFrame, type PlazaAppearance, type PlazaPlayerPose, type PetPatrol } from './plaza-actors';

const DEFAULT_NPC_ORIGIN_Y = 88;
const NPC_LABEL_MARGIN_PX = 6;
const PLAYER_LABEL_OFFSET_Y = -6;

/** 僅描述據點精靈的錨點與圖像來源。互動和對話由遊戲處理。 */
export interface PlazaNpcView {
  readonly id: string;
  readonly roX: number;
  readonly roZ: number;
  readonly direction: number;
  readonly loadSprite?: () => Promise<SpriteAsset>;
}

/** 提供目前相機下的名牌位置，供宿主更新畫面。 */
export interface ProjectedPlazaLabels {
  readonly npcs: ReadonlyArray<{ readonly id: string; readonly x: number; readonly y: number; readonly visible: boolean }>;
  readonly player: ScreenPoint;
}

/** 計算 NPC 待機影格的中位數頭頂偏移（像素），對齊原作 `addNpc` 的 `top`。 */
function medianIdleOriginY(asset: SpriteAsset, direction: number): number {
  const dirs = asset.data.actions?.['idle']?.dirs;
  if (!dirs || dirs.length === 0) return DEFAULT_NPC_ORIGIN_Y;
  const dirFrames = dirs[((direction % dirs.length) + dirs.length) % dirs.length] ?? [];
  const origins = dirFrames
    .map((entry) => {
      const idx = typeof entry === 'number' ? entry : entry[0];
      return idx !== undefined ? asset.data.frames[idx]?.[5] : undefined;
    })
    .filter((v): v is number => typeof v === 'number' && v > 0)
    .sort((a, b) => a - b);
  return origins.length > 0 ? origins[origins.length >> 1] : DEFAULT_NPC_ORIGIN_Y;
}

/** 繪製廣場和南門。每個據點持有獨立的世界、地形與精靈。 */
export class PlazaViewport {
  private readonly world: WorldRenderer;
  private readonly ambient = new THREE.AmbientLight(0xffffff, 0.85);
  private readonly sun = new THREE.DirectionalLight(0xffffff, 0.6);
  private readonly actors: PlazaActors;
  private readonly terrain: TerrainRenderer;
  private readonly npcBillboards = new Map<string, SpriteBillboard>();
  private readonly npcOrigins = new Map<string, number>();
  // 直立貼圖每幀會沿視線軸偏移 object3d.position，NPC 的地面座標必須另存，
  // 否則從 position 回讀會讓偏移逐幀累加，NPC 一路漂出畫面。
  private readonly npcAnchors = new Map<string, { x: number; z: number }>();
  private readonly viewProjMatrix = new THREE.Matrix4();
  private readonly cameraUpVec = new THREE.Vector3();
  private viewportWidth = 1280;
  private viewportHeight = 800;
  private lastTime = 0;
  private disposed = false;
  readonly ready: Promise<void>;

  /** 啟動地形與 NPC 載入。即使載入尚未完成，離場時也須釋放場景。 */
  constructor(
    canvas: HTMLCanvasElement,
    layout: Required<Pick<TerrainOptions, 'mapRoot' | 'worldWidth' | 'worldHeight'>>,
    npcs: readonly PlazaNpcView[],
    patrol: PetPatrol,
    options?: WorldRendererOptions,
  ) {
    this.world = new WorldRenderer(canvas, options);
    this.sun.position.set(400, 800, 300);
    this.world.sceneRef.add(this.ambient, this.sun);

    this.terrain = new TerrainRenderer(this.world.sceneRef, layout);
    this.actors = new PlazaActors(this.world, patrol, (x, y) => this.terrain.heightAt(x, y));
    const npcAssets: Promise<void>[] = [];
    for (const npc of npcs) {
      const billboard = new SpriteBillboard(document.createElement('canvas'));
      billboard.object3d.visible = false;
      const anchor = roToWorld(npc.roX, npc.roZ, layout.worldWidth, layout.worldHeight);
      billboard.object3d.position.set(anchor.x, 0, anchor.y);
      this.npcAnchors.set(npc.id, { x: anchor.x, z: anchor.y });
      this.world.sceneRef.add(billboard.object3d);
      this.npcBillboards.set(npc.id, billboard);
      this.npcOrigins.set(npc.id, DEFAULT_NPC_ORIGIN_Y);
      if (npc.loadSprite) {
        npcAssets.push(npc.loadSprite().then((asset) => {
          if (this.disposed) return;
          const frame = spriteFrame(asset, 'idle', npc.direction, 0);
          // 名牌錨點用實際繪製的影格 originY，確保名牌永遠貼在精靈頭頂上。
          this.npcOrigins.set(npc.id, frame?.originY ?? medianIdleOriginY(asset, npc.direction));
          applyFrame(billboard, asset, frame);
        }).catch(() => undefined));
      }
    }
    this.ready = Promise.all([this.terrain.ready, ...npcAssets]).then(() => undefined);
  }

  /** 僅在據點仍開啟時更新外觀。 */
  setAppearance(appearance: PlazaAppearance): void {
    if (!this.disposed) this.actors.setAppearance(appearance);
  }

  /** 將行走網格吸附後的 NPC 世界座標同步回場景精靈與標籤基準點。 */
  syncNpcPositions(npcWorlds: ReadonlyArray<PlazaPoint & { id: string }>): void {
    for (const npc of npcWorlds) {
      const billboard = this.npcBillboards.get(npc.id);
      if (!billboard) continue;
      billboard.object3d.position.x = npc.x;
      billboard.object3d.position.z = npc.y;
      this.npcAnchors.set(npc.id, { x: npc.x, z: npc.y });
    }
  }

  /** 取得與地形位置一致的碰撞網格。地圖未就緒時回傳空值。 */
  walkGrid(): WalkGrid | null {
    return this.terrain.walkGrid() ?? null;
  }

  /** 世界座標是否可行走（地形碰撞查詢）。 */
  terrainWalkable(x: number, y: number): boolean {
    return this.terrain.isWalkable(x, y) ?? true;
  }

  /** 螢幕像素 → 地面世界點（原作 world3d.pickGround：射線交 y=0 平面）。 */
  pickGround(screenX: number, screenY: number): { x: number; y: number } | null {
    if (this.disposed) return null;
    const cam = this.world.cameraRef;
    const ndcX = (screenX / Math.max(1, this.viewportWidth)) * 2 - 1;
    const ndcY = -(screenY / Math.max(1, this.viewportHeight)) * 2 + 1;
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), cam);
    const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(ground, hit)) return null;
    return { x: hit.x, y: hit.z };
  }

  /** 依玩家位置、原作廣場鏡頭與動作渲染一幀。 */
  render(
    player: PlazaPoint,
    camera: PlazaCameraState,
    pose: PlazaPlayerPose,
    walkGrid: WalkGrid | null,
  ): void {
    if (this.disposed) return;
    const now = performance.now();
    const dtSec = this.lastTime ? Math.min(0.1, (now - this.lastTime) / 1000) : 0;
    this.lastTime = now;
    this.terrain.update(dtSec);

    const ground = this.terrain.heightAt(player.x, player.y) ?? 0;
    const pose3d = computePlazaCameraPose(
      camera,
      player.x,
      player.y,
      ground,
      this.viewportWidth,
      this.viewportHeight,
      (x, z) => this.terrain.heightAt(x, z) ?? 0,
    );
    const cam = this.world.cameraRef;
    cam.fov = pose3d.fov;
    cam.aspect = pose3d.aspect;
    cam.near = pose3d.near;
    cam.far = pose3d.far;
    cam.updateProjectionMatrix();
    cam.position.set(pose3d.eye.x, pose3d.eye.y, pose3d.eye.z);
    cam.up.set(0, 1, 0);
    cam.lookAt(pose3d.lookAt.x, pose3d.lookAt.y, pose3d.lookAt.z);
    cam.updateMatrixWorld();

    // NPC 與寵物同樣直立擺放，避免鏡頭俯角讓平面斜穿石板地被裁掉下半身。
    for (const [id, billboard] of this.npcBillboards) {
      const anchor = this.npcAnchors.get(id);
      if (!anchor) continue;
      placeUprightBillboard(billboard.object3d, cam, anchor.x, this.terrain.heightAt(anchor.x, anchor.z) ?? 0, anchor.z, 0);
    }
    this.actors.renderPlayer(player, ground, pose, now);
    this.actors.renderPet(player, camera.yaw, now, dtSec, walkGrid ?? this.terrain.walkGrid());
    this.world.render();
  }

  /** 將所有 NPC 頭頂與玩家腳下座標投影到螢幕像素（供遊戲迴圈直接更新 DOM，不觸發變更偵測）。 */
  projectLabels(player: PlazaPoint): ProjectedPlazaLabels {
    const cam = this.world.cameraRef;
    this.viewProjMatrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.cameraUpVec.set(0, 1, 0).applyQuaternion(cam.quaternion);
    const elems = this.viewProjMatrix.elements;
    const width = this.viewportWidth;
    const height = this.viewportHeight;

    const npcs: Array<{ id: string; x: number; y: number; visible: boolean }> = [];
    for (const [id, billboard] of this.npcBillboards) {
      const anchor = this.npcAnchors.get(id);
      const pos = anchor
        ? { x: anchor.x, y: this.terrain.heightAt(anchor.x, anchor.z) ?? 0, z: anchor.z }
        : billboard.object3d.position;
      const originY = this.npcOrigins.get(id) ?? DEFAULT_NPC_ORIGIN_Y;
      // 原作 `spriteLift(e) = e * shared.camUp.value.y`，而 `setView` 設
      // `camUp.value.set(0, 1/Math.max(.5, Math.cos(pitch)), 0)`（soul_linker @2278600）：
      // 只沿世界 Y 抬升，並用 1/cos(pitch) 補償俯角造成的螢幕縮短。
      const liftWorld = (originY + NPC_LABEL_MARGIN_PX) * BILLBOARD_SCALE;
      const liftScale = 1 / Math.max(0.5, this.cameraUpVec.y);
      const head = { x: pos.x, y: pos.y + liftWorld * liftScale, z: pos.z };
      const projected = projectWorldPointToScreen(head, elems, width, height);
      npcs.push({ id, ...projected });
    }

    const ground = this.terrain.heightAt(player.x, player.y) ?? 0;
    const playerPoint = projectWorldPointToScreen(
      { x: player.x, y: ground + PLAYER_LABEL_OFFSET_Y, z: player.y },
      elems,
      width,
      height,
    );
    return { npcs, player: playerPoint };
  }

  /** 同步場景尺寸與地面射線的座標範圍。 */
  resize(width: number, height: number): void {
    if (this.disposed) return;
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);
    this.world.resize(this.viewportWidth, this.viewportHeight);
  }

  /** 離場後忽略載入結果。畫布不再使用時可一併釋放 WebGL context。 */
  dispose(options?: { readonly releaseContext?: boolean }): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const billboard of this.npcBillboards.values()) billboard.dispose();
    this.npcBillboards.clear();
    this.npcOrigins.clear();
    this.npcAnchors.clear();
    this.actors.dispose();
    this.terrain.dispose();
    this.ambient.removeFromParent();
    this.sun.removeFromParent();
    this.world.dispose();
    if (options?.releaseContext) this.world.rendererRef.forceContextLoss?.();
  }
}
