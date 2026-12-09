import * as THREE from 'three';
import {
  BILLBOARD_SCALE,
  SpriteBillboard,
  TerrainRenderer,
  WorldRenderer,
  paperdollFrameRect,
  placePaperdollBillboard,
  placeUprightBillboard,
  spriteFrameRect,
  type SpriteFrameRect,
} from '@shared/lib/world-renderer';
import {
  PAPERDOLL_WALK_CYCLE_MS,
  PaperdollAnimationClock,
  composePaperdollLayers,
  paperdollAnimationFrame,
  paperdollDirection,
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
import type { WalkGrid } from '@shared/lib/walk-grid';
import { PLAZA_MAP_ID, type PlazaNpc } from '../model/npc-registry';
import { computePlazaCameraPose, type PlazaCameraState } from '../model/plaza-camera';
import {
  projectWorldPointToScreen,
  type ScreenPoint,
} from '../model/plaza-labels';
import { PlazaPetPatrol } from '../model/plaza-pet-patrol';
import type { PlazaPoint } from '../model/town-engine';

const WORLD_WIDTH = 4096;
const WORLD_HEIGHT = 4096;
const DEFAULT_NPC_ORIGIN_Y = 88;
const NPC_LABEL_MARGIN_PX = 6;
const PLAYER_LABEL_OFFSET_Y = -6;
// 原作 M1 的 ZH。寵物以自己的走路動作計時。
const PET_WALK_CYCLE_MS = 600;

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
export function directionFromMove(moveX: number, moveY: number, yaw = 0): number {
  return paperdollDirection(moveX, moveY, yaw);
}

/** 廣場角色目前的動畫及貼圖方向。 */
interface PlazaPlayerPose {
  readonly moving: boolean;
  readonly direction: number;
}

/**
 * 廣場 Three.js 場景：地圖地形、角色與 NPC 的面向鏡頭精靈、鏡頭。
 * 純 TypeScript，在 Angular change detection 之外執行。
 */
export class PlazaScene {
  private readonly world: WorldRenderer;
  private terrain: TerrainRenderer | null = null;
  private readonly playerAnimation = new PaperdollAnimationClock();
  private readonly playerLayers: SpriteBillboard[] = [];
  private readonly petBillboard = new SpriteBillboard(document.createElement('canvas'));
  private readonly petAnimation = new PaperdollAnimationClock();
  private readonly petPatrol = new PlazaPetPatrol();
  private readonly npcBillboards = new Map<string, SpriteBillboard>();
  private readonly npcOrigins = new Map<string, number>();
  // 直立貼圖每幀會沿視線軸偏移 object3d.position，NPC 的地面座標必須另存，
  // 否則從 position 回讀會讓偏移逐幀累加，NPC 一路漂出畫面。
  private readonly npcAnchors = new Map<string, { x: number; z: number }>();
  private readonly viewProjMatrix = new THREE.Matrix4();
  private readonly cameraUpVec = new THREE.Vector3();
  private viewportWidth = 1280;
  private viewportHeight = 800;
  private appearance?: { body: SpriteAsset; head?: SpriteAsset; equipment?: PaperdollEquipmentAssets; pet?: SpriteAsset; falcon?: SpriteAsset };
  private readonly reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  private lookKey = '';
  private lookRevision = 0;
  private lastTime = 0;
  private disposed = false;
  private readonly npcReady: Promise<void>;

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
    const npcAssets: Promise<void>[] = [];
    for (const npc of npcs) {
      const spritePath = manifest.sprites[npc.spriteId];
      const billboard = new SpriteBillboard(document.createElement('canvas'));
      billboard.object3d.visible = false;
      const anchor = this.roToWorld(npc.roX, npc.roZ);
      billboard.object3d.position.set(anchor.x, 0, anchor.y);
      this.npcAnchors.set(npc.id, { x: anchor.x, z: anchor.y });
      this.world.sceneRef.add(billboard.object3d);
      this.npcBillboards.set(npc.id, billboard);
      this.npcOrigins.set(npc.id, DEFAULT_NPC_ORIGIN_Y);
      if (spritePath) {
        npcAssets.push(loadSpriteAsset(spritePath).then((asset) => {
          if (this.disposed) return;
          const frame = spriteFrame(asset, 'idle', npc.direction, 0);
          // 名牌錨點用實際繪製的影格 originY，確保名牌永遠貼在精靈頭頂上。
          this.npcOrigins.set(npc.id, frame?.originY ?? medianIdleOriginY(asset, npc.direction));
          this.applyFrame(billboard, asset, frame);
        }).catch(() => undefined));
      }
    }
    this.npcReady = Promise.all(npcAssets).then(() => undefined);
  }

  get ready(): Promise<void> {
    return Promise.all([this.terrain?.ready, this.npcReady]).then(() => undefined);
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

  /** 載入廣場角色外觀。角色有獵鷹天賦時，另讀取肩上部件。 */
  async setPlayerLook(look: CharacterLook, parts: PaperdollEquipmentLook, petId?: string, falcon = false): Promise<void> {
    const { gender, hair, hairColor, cloth } = look;
    const key = JSON.stringify([look, parts, petId, falcon]);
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
      const [bodyAsset, headAsset, equipment, petAsset, falconAsset] = await Promise.all([
        loadSpriteAsset(body.json, cloth),
        optionalSprite(head?.json, hairColor),
        loadPaperdollEquipment(this.manifest, parts).catch(() => undefined),
        optionalSprite(pet),
        optionalSprite(falcon ? this.manifest.characters.falcon : undefined),
      ]);
      if (!this.disposed && revision === this.lookRevision) {
        if (this.appearance?.pet !== petAsset) this.petPatrol.reset();
        this.appearance = { body: bodyAsset, head: headAsset, equipment, pet: petAsset, falcon: falconAsset };
      }
    } catch {
      if (revision === this.lookRevision) this.lookKey = '';
    }
  }

  /** 世界座標是否可行走（地形碰撞查詢）。 */
  terrainWalkable(x: number, y: number): boolean {
    return this.terrain?.isWalkable(x, y) ?? true;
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
    this.terrain?.update(dtSec);

    const ground = this.terrain?.heightAt(player.x, player.y) ?? 0;
    const pose3d = computePlazaCameraPose(
      camera,
      player.x,
      player.y,
      ground,
      this.viewportWidth,
      this.viewportHeight,
      (x, z) => this.terrain?.heightAt(x, z) ?? 0,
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
      placeUprightBillboard(billboard.object3d, cam, anchor.x, this.terrain?.heightAt(anchor.x, anchor.z) ?? 0, anchor.z, 0);
    }
    this.renderPlayer(player, ground, pose, now);
    this.renderPet(player, camera.yaw, now, dtSec, walkGrid ?? this.terrain?.walkGrid());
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
        ? { x: anchor.x, y: this.terrain?.heightAt(anchor.x, anchor.z) ?? 0, z: anchor.z }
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

    const ground = this.terrain?.heightAt(player.x, player.y) ?? 0;
    const playerPoint = projectWorldPointToScreen(
      { x: player.x, y: ground + PLAYER_LABEL_OFFSET_Y, z: player.y },
      elems,
      width,
      height,
    );
    return { npcs, player: playerPoint };
  }

  /** 依角色動作與鏡頭方向合成紙娃娃。 */
  private renderPlayer(player: PlazaPoint, ground: number, pose: PlazaPlayerPose, now: number): void {
    const appearance = this.appearance;
    if (!appearance) return;
    const { body, head, equipment, falcon } = appearance;
    const action = pose.moving ? 'walk' : equipment?.weapon || equipment?.shield ? 'ready' : 'idle';
    const elapsed = this.playerAnimation.elapsed(action, now);
    const tick = paperdollAnimationFrame(body.data, action, pose.direction, elapsed,
      pose.moving ? PAPERDOLL_WALK_CYCLE_MS : undefined);
    const layers = composePaperdollLayers(body, head, equipment, action, pose.direction, tick,
      falcon ? { asset: falcon, elapsedMs: this.reducedMotion?.matches ? 0 : now } : undefined);
    for (let i = 0; i < layers.length; i++) {
      const { asset, entry, dx, dy } = layers[i];
      const frame = paperdollFrameRect(asset.data.frames[entry[0]], dx, dy);
      let billboard = this.playerLayers[i];
      if (!billboard) {
        billboard = new SpriteBillboard(document.createElement('canvas'), 1);
        this.world.sceneRef.add(billboard.object3d);
        this.playerLayers[i] = billboard;
      }
      billboard.object3d.renderOrder = 3 + i;
      billboard.object3d.name = layers[i]!.role;
      this.applyFrame(billboard, asset, frame);
      placePaperdollBillboard(billboard.object3d, this.world.cameraRef, player.x, ground, player.y, i);
    }
    for (const billboard of this.playerLayers.slice(layers.length)) billboard.object3d.visible = false;
  }

  /** 依寵物自己的位置與動作擺放貼圖，並將朝向投影至鏡頭。 */
  private renderPet(player: PlazaPoint, yaw: number, now: number, dtSec: number, grid?: WalkGrid | null): void {
    this.petBillboard.object3d.visible = false;
    const pet = this.appearance?.pet;
    if (!pet || !grid) return;
    const reduced = this.reducedMotion?.matches ?? false;
    const { position: { x, y }, facing, moving } = this.petPatrol.advance(player, grid, dtSec, reduced);
    const action = moving ? 'walk' : 'idle';
    const direction = directionFromMove(facing.x, facing.y, yaw);
    const elapsed = this.petAnimation.elapsed(action, now);
    const tick = paperdollAnimationFrame(pet.data, action, direction, elapsed, PET_WALK_CYCLE_MS);
    // 先換影格再擺位：換影格會重設縮放，擺位要保留直立的高度補償。
    this.applyFrame(this.petBillboard, pet, spriteFrame(pet, action, direction, tick));
    placeUprightBillboard(
      this.petBillboard.object3d, this.world.cameraRef, x, this.terrain?.heightAt(x, y) ?? 0, y, 0,
    );
  }

  resize(width: number, height: number): void {
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);
    this.world.resize(this.viewportWidth, this.viewportHeight);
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
