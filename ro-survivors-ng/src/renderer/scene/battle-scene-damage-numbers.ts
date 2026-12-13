import type { BattleSpriteBatches } from '../sprites/battle-sprite-batches';
import type { BattleEvent, DamageNumberSeries } from '@game/presentation';
import type { AssetManifest } from '../resources/manifest.types';
import type { BattleDisplaySettings as PlayerPreferences } from './battle-render-services';
import type { Matrix4, Scene } from 'three';
import type { ProjectedAnchor } from '../camera/battle-camera';

/** 浮字投影使用 CSS 像素。輸出物件可以跨影格重用。 */
export type ProjectedDamageNumber = ProjectedAnchor;

/** 以世界座標查詢浮字在螢幕上的投影。 */
type ProjectNumber = (x: number, y: number, z: number, out?: ProjectedDamageNumber) => ProjectedDamageNumber | null;

/** 場景交付給浮字層的傷害或治療事件。 */
type NumberEvent = Extract<BattleEvent, { type: 'damage' | 'heal' }>;

/** 浮字動畫可讀取當前影格的怪物繪製位置。 */
type ReadNumberTarget = (id: number) => { readonly x: number; readonly y: number; readonly z: number } | undefined;

/** 戰鬥場景使用的浮字層。場景持有實例，並在離場時釋放。 */
export interface BattleSceneDamageNumbers {
  readonly ready: Promise<void>;
  /** 套用本影格生效的浮字偏好。 */
  applySettings(preferences: Partial<Pick<PlayerPreferences,
    'damageNumbers' | 'straightNumbers' | 'fxQuality' | 'numberDisplay' | 'comboSummaryOnly'>>): void;
  /** 以事件及呈現時間建立傷害或治療浮字。 */
  add(event: NumberEvent, color: string, timestamp: number, elapsedMs: number): void;
  /** 把回音累計到該連擊與目標。 */
  addEcho(series: DamageNumberSeries, targetId: number, elapsedMs: number): void;
  /** 依呈現時間、鏡頭和目前目標位置更新浮字。 */
  update(deltaMs: number, reducedMotion: boolean, cameraMatrix: Matrix4, elapsedMs: number,
    readTarget: ReadNumberTarget, focalLengthPx: number, liftScale: number): void;
  /** 在疊層繪製暴擊特效。 */
  drawCritical(ctx: CanvasRenderingContext2D, width: number, height: number, project: ProjectNumber): void;
  /** 在疊層繪製多段命中的累計傷害。 */
  drawTotals(ctx: CanvasRenderingContext2D, project: ProjectNumber, width: number, height: number): void;
  /** 回傳可避免與浮字重疊的提示高度。 */
  clearNoticeY(x: number, y: number, width: number, height: number, project: ProjectNumber): number;
  /** 重播倒轉時清除上一段時間的浮字。 */
  clearNumbers(): void;
  /** 結束呈現並釋放浮字的繪圖資源。 */
  dispose(): void;
}

/** 頁面在掛載場景時供應浮字實作與顏色規則。 */
export interface BattleSceneDamageNumberOptions {
  /** 使用場景持有的地形查詢及精靈批次建立浮字層。 */
  create(scene: Scene, manifest: AssetManifest, heightAt: (x: number, y: number) => number,
    criticalOnOverlay: boolean | undefined, batches: BattleSpriteBatches): BattleSceneDamageNumbers;
  /** 決定傷害或治療事件的顏色。 */
  color(event: NumberEvent): string;
}
