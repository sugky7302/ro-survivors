import * as THREE from 'three';
import type { BattleState, PresentationFrame } from '@game/presentation';
import { BattleCamera } from '../camera/battle-camera';
import { BattleSpriteBatches } from '../sprites/battle-sprite-batches';
import { RoomDungeon } from '../terrain/room-dungeon';
import { TerrainRenderer, type TerrainOptions } from '../terrain/terrain';
import { WorldRenderer, type WorldRendererOptions } from './world-renderer';

/** 本幀的真實時間與呈現時間。倍速只套用於視覺效果，地形與相機使用原始幀間隔。 */
export interface ViewportFrame extends PresentationFrame {
  readonly scene: PresentationFrame['scene'] & Pick<BattleState, 'roomCombat'>;
  readonly timestamp: number;
  readonly visualTimeMs: number;
  readonly visualDeltaMs: number;
  readonly reducedMotion: boolean;
  readonly hidden: boolean;
}

/**
 * 在呼叫端提供的畫布掛載單局場景。圖層借用世界、相機和精靈批次，
 * 離場時須先釋放各圖層。此物件不排程更新，也不消費遊戲事件佇列。
 */
export class BattleViewport {
  readonly world: WorldRenderer;
  readonly terrain: TerrainRenderer;
  readonly camera: BattleCamera;
  readonly sprites: BattleSpriteBatches;
  private readonly ambient = new THREE.AmbientLight(0xffffff, 0.85);
  private readonly sun = new THREE.DirectionalLight(0xffffff, 0.6);
  private disposed = false;
  private dungeon?: RoomDungeon;
  private previousBackground: THREE.Scene['background'] = null;
  private roomResize?: ResizeObserver;
  private pendingSize?: DOMRectReadOnly;

  /** 建立獨立的圖形資源。地圖載入完成前可透過 ready 等待。 */
  constructor(private readonly canvas: HTMLCanvasElement, terrain: TerrainOptions, options?: WorldRendererOptions) {
    this.world = new WorldRenderer(canvas, options);
    const scene = this.world.sceneRef;
    this.terrain = new TerrainRenderer(scene, terrain);
    this.camera = new BattleCamera(this.world.cameraRef, (x, z) => this.terrain.heightAt(x, z));
    this.sprites = new BattleSpriteBatches(scene);
    this.world.rendererRef.setTransparentSort?.(this.sprites.sortTransparent);
    this.sun.position.set(400, 800, 300);
    scene.add(this.ambient, this.sun);
  }

  /** 地圖載入失敗時由呼叫端處理錯誤並釋放場景。 */
  get ready(): Promise<void> {
    return this.terrain.ready;
  }

  /** 讓畫布與 HUD 投影使用相同的 CSS 像素尺寸。 */
  resize(width: number, height: number): void {
    if (this.disposed) return;
    this.camera.resize(width, height);
    this.world.resize(this.camera.width, this.camera.height);
  }

  /** 只追蹤房間的可見畫布。延至繪製時才更新尺寸，避免暫停中清掉最後一幀。 */
  private syncRoomSize(): void {
    if (!this.roomResize && typeof ResizeObserver !== 'undefined') {
      this.roomResize = new ResizeObserver(([entry]) => {
        if (entry && entry.contentRect.width > 0 && entry.contentRect.height > 0) this.pendingSize = entry.contentRect;
      });
      this.roomResize.observe(this.canvas);
    }
    const size = this.pendingSize;
    if (!size) return;
    this.pendingSize = undefined;
    if (size.width !== this.camera.width || size.height !== this.camera.height) this.resize(size.width, size.height);
  }

  /** 釋放房間與尺寸監看。還原原始場景的可見地形及背景，避免覆蓋下一場。 */
  private leaveDungeon(): void {
    if (!this.dungeon) return;
    this.dungeon.dispose();
    this.dungeon = undefined;
    this.world.sceneRef.background = this.previousBackground;
    this.previousBackground = null;
    this.terrain.setDungeonActive(false);
    this.roomResize?.disconnect();
    this.roomResize = undefined;
    this.pendingSize = undefined;
  }

  /** 使用已插值的位置定位相機。圖層同步更新後才排序透明精靈並提交畫面。 */
  render(frame: ViewportFrame, drawLayers?: (ground: number) => void): void {
    if (this.disposed) return;
    const { scene, story, events, timestamp, visualTimeMs, visualDeltaMs, reducedMotion, hidden } = frame;
    const dt = frame.renderDeltaMs / 1000;
    const room = scene.roomCombat;
    if (room) {
      this.syncRoomSize();
      if (!this.dungeon) {
        this.terrain.setDungeonActive(true);
        this.previousBackground = this.world.sceneRef.background;
        this.world.sceneRef.background = new THREE.Color(0x12141d);
        this.dungeon = new RoomDungeon(this.world.sceneRef, this.terrain.roomAtlas);
      }
      this.dungeon.update(room, visualTimeMs, reducedMotion, scene.player);
    } else {
      this.leaveDungeon();
      this.terrain.update(dt);
    }
    const player = story?.player ?? scene.player;
    const ground = this.terrain.heightAt(player.x, player.y);
    const shake = this.camera.sampleShake(events, timestamp, visualTimeMs, visualDeltaMs, reducedMotion, hidden);
    if (story?.camera) this.camera.applyStoryCamera(story.camera, shake);
    else this.camera.applyBattleCamera(player.x, player.y, ground, shake.x, shake.y, dt, room);
    drawLayers?.(ground);
    if (this.disposed) return;
    this.sprites.prepare(this.world.cameraRef);
    this.world.render();
  }

  /** 解除尺寸監看並歸還場景資源。同畫布換場時保留 WebGL context。 */
  dispose(options?: { readonly releaseContext?: boolean }): void {
    if (this.disposed) return;
    this.disposed = true;
    this.leaveDungeon();
    this.sprites.dispose();
    this.terrain.dispose();
    this.ambient.removeFromParent();
    this.sun.removeFromParent();
    this.world.dispose();
    if (options?.releaseContext) this.world.rendererRef.forceContextLoss?.();
  }
}
