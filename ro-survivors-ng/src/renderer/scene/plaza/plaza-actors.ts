import type { Point, WalkGrid } from '@engine';
import type { SpriteAsset } from '../../resources/sprite.types';
import type { PaperdollEquipmentAssets } from '../../resources/paperdoll.types';
import { paperdollFrameRect, placePaperdollBillboard, PlayerPaperdollTextures } from '../../sprites/paperdoll-billboard';
import {
  PAPERDOLL_WALK_CYCLE_MS, PaperdollAnimationClock, paperdollAnimationFrame, paperdollDirection,
} from '../../sprites/paperdoll-animation';
import { composePaperdollLayers } from '../../sprites/paperdoll-layers';
import { SpriteBillboard, placeUprightBillboard, type SpriteFrameRect } from '../../sprites/sprite-billboard';
import { spriteFrame } from '../../sprites/sprite-frame';
import type { WorldRenderer } from '../world-renderer';

const PET_WALK_CYCLE_MS = 600;

/** 描述可共用的解碼圖像。場景只擁有為這些圖像建立的貼圖。 */
export interface PlazaAppearance {
  readonly body: SpriteAsset;
  readonly head?: SpriteAsset;
  readonly equipment?: PaperdollEquipmentAssets;
  readonly pet?: SpriteAsset;
  readonly falcon?: SpriteAsset;
}

/** 由宿主提供寵物位置，讓場景不必載入巡邏或尋路規則。 */
export interface PetPatrol {
  /** 更換寵物時清除先前的路徑。 */
  reset(): void;
  /** 回傳本幀要繪製的寵物姿勢。 */
  advance(player: Point, grid: WalkGrid, dtSec: number, reduced: boolean): {
    readonly position: Point;
    readonly facing: Point;
    readonly moving: boolean;
  };
}

/** 廣場角色目前的動畫及貼圖方向。 */
export interface PlazaPlayerPose {
  readonly moving: boolean;
  readonly direction: number;
}

/** 找到影格時才顯示貼圖，避免尚未載入的精靈遮住地形。 */
export function applyFrame(billboard: SpriteBillboard, asset: SpriteAsset, frame?: SpriteFrameRect): void {
  if (!frame) return;
  billboard.setTexture(asset.image);
  billboard.setFrame(frame);
  billboard.object3d.visible = true;
}

/** 管理同一位角色、隨身部件與寵物的動畫時鐘和貼圖。 */
export class PlazaActors {
  private readonly playerAnimation = new PaperdollAnimationClock();
  // 遮擋順序會隨方向改變。以部位保存貼圖，避免轉向時兩個圖層互相重傳圖集。
  private readonly playerLayers = new Map<string, SpriteBillboard>();
  private readonly playerTextures: PlayerPaperdollTextures;
  private petBillboard?: SpriteBillboard;
  private readonly petAnimation = new PaperdollAnimationClock();
  private appearance?: PlazaAppearance;
  private readonly reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

  /** 借用據點的相機與地形。第一次顯示角色時才配置貼圖。 */
  constructor(
    private readonly world: WorldRenderer,
    private readonly petPatrol: PetPatrol,
    private readonly heightAt: (x: number, y: number) => number,
  ) {
    this.playerTextures = new PlayerPaperdollTextures(world.rendererRef);
  }

  /** 保留同一寵物的巡邏進度，換裝時一併釋放舊部件。 */
  setAppearance(appearance: PlazaAppearance): void {
    if (this.appearance?.pet !== appearance.pet) {
      this.petPatrol.reset();
      this.petBillboard?.dispose();
      this.petBillboard = undefined;
    }
    this.releaseLayers();
    this.appearance = appearance;
    this.playerTextures.setAppearance(appearance);
  }

  /** 釋放角色與寵物的貼圖，讓共用圖集留在素材快取。 */
  dispose(): void {
    this.releaseLayers();
    this.petBillboard?.dispose();
    this.petBillboard = undefined;
    this.appearance = undefined;
  }

  /** 清除已卸下的服飾，避免換裝後仍持有其材質。 */
  private releaseLayers(): void {
    for (const layer of this.playerLayers.values()) layer.dispose();
    this.playerLayers.clear();
    this.playerTextures.release();
  }

  /** 依角色動作與鏡頭方向合成紙娃娃。 */
  renderPlayer(player: Point, ground: number, pose: PlazaPlayerPose, now: number): void {
    const appearance = this.appearance;
    if (!appearance) return;
    const { body, head, equipment, falcon } = appearance;
    const action = pose.moving ? 'walk' : equipment?.weapon || equipment?.shield ? 'ready' : 'idle';
    const elapsed = this.playerAnimation.elapsed(action, now);
    const tick = paperdollAnimationFrame(body.data, action, pose.direction, elapsed,
      pose.moving ? PAPERDOLL_WALK_CYCLE_MS : undefined);
    const layers = composePaperdollLayers(body, head, equipment, action, pose.direction, tick,
      falcon ? { asset: falcon, elapsedMs: this.reducedMotion?.matches ? 0 : now } : undefined);
    for (const billboard of this.playerLayers.values()) billboard.object3d.visible = false;
    for (let i = 0; i < layers.length; i++) {
      const { role, asset, entry, dx, dy } = layers[i];
      const frame = paperdollFrameRect(asset.data.frames[entry[0]], dx, dy);
      let billboard = this.playerLayers.get(role);
      if (!billboard) {
        billboard = new SpriteBillboard(asset.image, 1);
        this.world.sceneRef.add(billboard.object3d);
        this.playerLayers.set(role, billboard);
      }
      billboard.object3d.renderOrder = 3 + i;
      billboard.object3d.name = role;
      this.playerTextures.draw(billboard, asset, frame);
      billboard.object3d.visible = true;
      placePaperdollBillboard(billboard.object3d, this.world.cameraRef, player.x, ground, player.y, i);
    }
  }

  /** 依寵物自己的位置與動作擺放貼圖，並將朝向投影至鏡頭。 */
  renderPet(player: Point, yaw: number, now: number, dtSec: number, grid?: WalkGrid | null): void {
    if (this.petBillboard) this.petBillboard.object3d.visible = false;
    const pet = this.appearance?.pet;
    if (!pet || !grid) return;
    if (!this.petBillboard) {
      this.petBillboard = new SpriteBillboard(pet.image);
      this.world.sceneRef.add(this.petBillboard.object3d);
    }
    const reduced = this.reducedMotion?.matches ?? false;
    const { position: { x, y }, facing, moving } = this.petPatrol.advance(player, grid, dtSec, reduced);
    const action = moving ? 'walk' : 'idle';
    const direction = paperdollDirection(facing.x, facing.y, yaw);
    const elapsed = this.petAnimation.elapsed(action, now);
    const tick = paperdollAnimationFrame(pet.data, action, direction, elapsed, PET_WALK_CYCLE_MS);
    // 先換影格再擺位：換影格會重設縮放，擺位要保留直立的高度補償。
    applyFrame(this.petBillboard, pet, spriteFrame(pet, action, direction, tick));
    placeUprightBillboard(
      this.petBillboard.object3d, this.world.cameraRef, x, this.heightAt(x, y), y, 0,
    );
  }
}
