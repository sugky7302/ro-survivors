import * as THREE from 'three';
import { DEFAULT_PREFERENCES, type PlayerPreferences } from '@entities/player-settings';
import {
  getSpriteFrameEntry, loadSpriteAsset, resolveManifestIconUrl, resolveManifestSpritePath,
  type AssetManifest, type SpriteAsset,
} from '@shared/lib/assets';
import type { BattleEvent } from '../model/battle-state';
import { criticalMonsterHitTier } from './battle-hit-feedback';
import { DamageNumberTextures } from './damage-number-textures';

/** 進入傷害浮字層的傷害或治療事件。 */
type NumberEvent = Extract<BattleEvent, { type: 'damage' | 'heal' }>;

/** 影像合成時使用的顏色與基礎大小。 */
interface CriticalNumberStyle {
  readonly color: string;
  readonly scale: number;
  readonly markCount: number;
}

/** 浮字透明度和高度依累計的呈現時間更新。 */
interface DamageNumber {
  readonly sprite: THREE.Sprite;
  readonly startX: number;
  readonly startY: number;
  readonly startZ: number;
  readonly textureKey: string;
  readonly tier: number;
  readonly width: number;
  ageMs: number;
}

/** 保留浮字開關、直線模式與依品質限制顯示數量的設定。 */
type NumberPreferences = Pick<PlayerPreferences, 'damageNumbers' | 'straightNumbers' | 'fxQuality'>;

// 第二、四階取相鄰的黃、橘、紅錨點之間的 RGB 中值。
const CRITICAL_COLORS = ['#ffe066', '#ffc052', '#ff9f3d', '#ff7d49', '#ff5a55'] as const;
const MAX_CRITICAL_MARKS = 8;

// 原作 e7 的同時顯示上限。保留少量位置給暴擊浮字。
const NUMBER_LIMIT = { high: 120, mid: 60, low: 25 } as const;
const CRITICAL_RESERVED = 6;
const CRITICAL_WINDOW_MS = 50;
const CRITICAL_START_LIMIT = 3;
// 以 2.4 倍像素繪製貼圖，再換回原作 1.8 倍的世界尺寸。
const CRITICAL_ATLAS_SCALE = 2.4;
const CRITICAL_CANVAS_WIDTH = 128;
const CRITICAL_CANVAS_HEIGHT = 96;
const HIGH_TIER_CANVAS_WIDTH = 256;
const MARK_ADVANCE = 5;
const CRITICAL_HEIGHT = CRITICAL_CANVAS_HEIGHT * 1.8 / CRITICAL_ATLAS_SCALE;
const CRITICAL_POP_SCALE = 2.125;

/** 取樣暴擊色。第五階以上沿用紅色。 */
function criticalColorIndex(tier: number): number {
  return Math.min(CRITICAL_COLORS.length - 1, Math.max(0, Math.trunc(tier) - 1));
}

/** 回傳階級的視覺樣式。限制字級及驚嘆號，避免極端階級遮住戰鬥畫面。 */
export function criticalNumberStyle(tier: number): CriticalNumberStyle {
  const level = Math.min(MAX_CRITICAL_MARKS, Math.max(1, Math.trunc(tier)));
  return {
    color: CRITICAL_COLORS[criticalColorIndex(level)] ?? CRITICAL_COLORS[0],
    scale: 1 + 0.08 * (level - 1),
    markCount: level === 1 ? 0 : level,
  };
}

/** 取樣暴擊浮字的升降與淡出，依原作 pJ 的兩種動態模式。 */
export function criticalNumberPose(ageMs: number, tier: number, straight: boolean, reducedMotion: boolean) {
  const progress = Math.min(1, Math.max(0, ageMs) / (straight ? 900 : 1500));
  const lift = straight
    ? 36 * progress
    : Math.max(-24, 0.34 * (140 * Math.sin(1.5 * Math.PI * progress) - 290 * progress));
  return {
    lift: reducedMotion ? 0 : lift,
    drift: straight || reducedMotion ? 0 : 0.34 * 260 * progress,
    scale: criticalNumberStyle(tier).scale * (straight || reducedMotion ? 1 : CRITICAL_POP_SCALE * (1 - progress)),
    opacity: straight ? Math.min(1, (1 - progress) / 0.4) : 1 - progress,
  };
}

/** 管理傷害浮字的資源與上限。暴擊的星爆和數字合成至同一張貼圖。 */
export class BattleDamageNumbers {
  private readonly numbers: DamageNumber[] = [];
  private readonly criticalStarts: number[] = [];
  private readonly textures = new DamageNumberTextures();
  private readonly glyphs: HTMLCanvasElement[] = [];
  private atlas?: SpriteAsset;
  private burst?: HTMLImageElement;
  private disposed = false;
  private preferences: NumberPreferences = DEFAULT_PREFERENCES;
  readonly ready: Promise<void>;

  /** 預載原作數字圖集與星爆。素材失敗時仍可顯示有色傷害。 */
  constructor(
    private readonly scene: THREE.Scene,
    manifest: AssetManifest,
    private readonly heightAt: (x: number, y: number) => number,
  ) {
    this.ready = this.loadArt(manifest);
  }

  /** 切換顯示設定時立即移除已停止顯示的浮字。 */
  applySettings(preferences: Partial<NumberPreferences>): void {
    this.preferences = {
      damageNumbers: preferences.damageNumbers ?? this.preferences.damageNumbers,
      straightNumbers: preferences.straightNumbers ?? this.preferences.straightNumbers,
      fxQuality: preferences.fxQuality ?? this.preferences.fxQuality,
    };
    if (!this.preferences.damageNumbers) this.clearNumbers();
  }

  /** 傷害文字共用場上限額。暴擊最多每 50 毫秒建立三張貼圖。 */
  add(event: NumberEvent, color: string, timestamp: number): void {
    if (!this.preferences.damageNumbers || event.amount <= 0) return;
    const tier = criticalMonsterHitTier(event);
    const limit = NUMBER_LIMIT[this.preferences.fxQuality] - (tier ? 0 : CRITICAL_RESERVED);
    if (this.numbers.length >= limit || (tier && !this.allowCritical(timestamp))) return;

    const canvasWidth = tier > 1 ? HIGH_TIER_CANVAS_WIDTH : CRITICAL_CANVAS_WIDTH;
    const style = criticalNumberStyle(tier);
    const entry = tier
      ? this.textures.acquire(event.amount, style.color, {
        variant: style.markCount,
        width: canvasWidth,
        height: CRITICAL_CANVAS_HEIGHT,
        paint: (context, amount) => this.paintCritical(context, amount, tier),
      })
      : this.textures.acquire(event.amount, color);
    if (!entry) return;
    // 首領貼圖或地形不應擋住浮字。
    const material = new THREE.SpriteMaterial({
      map: entry.texture, transparent: true, depthWrite: false, depthTest: false, toneMapped: !tier,
    });
    const sprite = new THREE.Sprite(material);
    const startY = this.heightAt(event.x, event.y) + 60;
    sprite.renderOrder = tier ? 21 : 20;
    sprite.position.set(event.x, startY, event.y);
    const width = tier ? canvasWidth * 1.8 / CRITICAL_ATLAS_SCALE : 48;
    if (tier) sprite.scale.set(width * style.scale, CRITICAL_HEIGHT * style.scale, 1);
    else sprite.scale.set(width, 24, 1);
    this.scene.add(sprite);
    this.numbers.push({
      sprite, startX: event.x, startY, startZ: event.y, textureKey: entry.key, tier, width, ageMs: 0,
    });
  }

  /** 更新正在顯示的浮字。暫停時傳入零，讓文字停於同一影格。 */
  update(deltaMs: number, reducedMotion: boolean, cameraMatrix: THREE.Matrix4): void {
    const [rightX, , rightZ] = cameraMatrix.elements;
    let kept = 0;
    for (const number of this.numbers) {
      const { sprite, tier } = number;
      number.ageMs += deltaMs;
      if (tier) {
        const pose = criticalNumberPose(number.ageMs, tier, this.preferences.straightNumbers, reducedMotion);
        sprite.position.set(
          number.startX + pose.drift * rightX, number.startY + pose.lift, number.startZ + pose.drift * rightZ,
        );
        sprite.scale.set(number.width * pose.scale, CRITICAL_HEIGHT * pose.scale, 1);
        sprite.material.opacity = pose.opacity;
      } else {
        sprite.position.z += 0.04 * deltaMs;
        sprite.material.opacity -= 0.0008 * deltaMs;
      }
      if (sprite.material.opacity > 0) this.numbers[kept++] = number;
      else this.remove(number);
    }
    this.numbers.length = kept;
  }

  /** 只檢查提示左右範圍內的浮字，將提示放到不重疊的上方空間。 */
  clearNoticeY(
    x: number, y: number, width: number, height: number,
    project: (x: number, y: number, z: number) => { x: number; y: number; scale: number } | null,
  ): number {
    const intervals: { top: number; bottom: number }[] = [];
    for (const { sprite } of this.numbers) {
      const center = project(sprite.position.x, sprite.position.y, sprite.position.z);
      if (!center || Math.abs(x - center.x) > (width + sprite.scale.x * center.scale) / 2) continue;
      const halfHeight = sprite.scale.y * center.scale / 2;
      const top = center.y - halfHeight - 2;
      if (top >= y) continue;
      intervals.push({ top, bottom: center.y + halfHeight + 2 });
    }
    intervals.sort((a, b) => b.top - a.top);
    for (const { top, bottom } of intervals) {
      if (bottom > y - height) y = top;
    }
    return y;
  }

  /** 釋放已顯示的貼圖，並忽略尚未完成的預載結果。 */
  dispose(): void {
    this.disposed = true;
    this.clearNumbers();
    this.textures.dispose();
    this.glyphs.length = 0;
    this.atlas = undefined;
    this.burst = undefined;
  }

  /** 限制新暴擊的滾動時間窗，避免同幀與相鄰幀大量配置貼圖。 */
  private allowCritical(timestamp: number): boolean {
    while (this.criticalStarts.length && timestamp - this.criticalStarts[0] >= CRITICAL_WINDOW_MS) {
      this.criticalStarts.shift();
    }
    if (this.criticalStarts.length >= CRITICAL_START_LIMIT) return false;
    this.criticalStarts.push(timestamp);
    return true;
  }

  /** 將數字圖集依暴擊色票著色。載入後可重複用於任意傷害值。 */
  private async loadArt(manifest: AssetManifest): Promise<void> {
    const atlasPath = resolveManifestSpritePath(manifest, 'fx_numbers');
    const burstPath = resolveManifestIconUrl(manifest, 'crit_burst');
    const atlas = atlasPath ? loadSpriteAsset(atlasPath) : undefined;
    const burst = burstPath ? new Image() : undefined;
    if (burst && burstPath) burst.src = burstPath;
    const [loadedAtlas, loadedBurst] = await Promise.allSettled([atlas, burst?.decode()]);
    if (this.disposed) return;
    if (loadedBurst.status === 'fulfilled') this.burst = burst;
    if (loadedAtlas.status !== 'fulfilled' || !loadedAtlas.value) return;
    this.atlas = loadedAtlas.value;
    const image = this.atlas.image;
    for (const color of CRITICAL_COLORS) {
      const tinted = document.createElement('canvas');
      tinted.width = image.width;
      tinted.height = image.height;
      const context = tinted.getContext('2d');
      if (!context) break;
      context.drawImage(image, 0, 0);
      context.globalCompositeOperation = 'multiply';
      context.fillStyle = color;
      context.fillRect(0, 0, image.width, image.height);
      context.globalCompositeOperation = 'destination-in';
      context.drawImage(image, 0, 0);
      this.glyphs.push(tinted);
    }
  }

  /** 先畫星爆，再畫對齊中心的像素數字及階級驚嘆號。 */
  private paintCritical(context: CanvasRenderingContext2D, amount: string, tier: number): void {
    const { color, markCount } = criticalNumberStyle(tier);
    const glyphs = this.glyphs[criticalColorIndex(tier)];
    const data = this.atlas?.data;
    const frames = data ? Array.from(amount).flatMap((digit) => {
      const entry = getSpriteFrameEntry(data, 'a0', 0, Number(digit));
      const frame = entry && data.frames[entry[0]];
      return frame ? [frame] : [];
    }) : [];
    const hasGlyphs = glyphs && frames.length === amount.length;
    const digitsWidth = hasGlyphs ? frames.reduce((sum, frame) => sum + frame[2] - 1, 1) : amount.length * 8;
    const width = digitsWidth + markCount * MARK_ADVANCE;
    const centerX = context.canvas.width / 2;
    const centerY = context.canvas.height / 2;
    const burstWidth = this.burst ? Math.max(this.burst.width * 0.55, digitsWidth + 14) : digitsWidth;
    const burstHeight = this.burst ? burstWidth * this.burst.height / this.burst.width : 11;
    const scale = Math.min(CRITICAL_ATLAS_SCALE,
      (context.canvas.width - 4) / Math.max(width, burstWidth), (context.canvas.height - 4) / burstHeight);
    if (this.burst) {
      context.imageSmoothingEnabled = false;
      context.drawImage(this.burst, centerX - burstWidth * scale / 2, centerY - burstHeight * scale / 2,
        burstWidth * scale, burstHeight * scale);
    }
    if (!hasGlyphs) {
      this.paintText(context, amount + '!'.repeat(markCount), color);
      return;
    }
    context.imageSmoothingEnabled = false;
    let x = Math.round(centerX - width * scale / 2);
    for (const [sx, sy, w, h] of frames) {
      context.drawImage(glyphs, sx, sy, w, h, x, Math.round(centerY - h * scale / 2), w * scale, h * scale);
      x += (w - 1) * scale;
    }
    const y = Math.round(centerY - 5.5 * scale);
    // 原作圖集只有數字。用同高的像素筆畫補上驚嘆號。
    for (let mark = 0; mark < markCount; mark++) {
      const left = Math.round(x + mark * MARK_ADVANCE * scale);
      context.fillStyle = '#1a1a1a';
      context.fillRect(left, y, 4 * scale, 11 * scale);
      context.fillStyle = color;
      context.fillRect(left + scale, y + scale, 2 * scale, 5 * scale);
      context.fillRect(left + scale, y + 8 * scale, 2 * scale, 2 * scale);
    }
  }

  /** 像素圖集缺失時以相同色彩與符號顯示暴擊。 */
  private paintText(context: CanvasRenderingContext2D, amount: string, color: string): void {
    context.font = '900 28px Nunito, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.lineWidth = 4;
    context.strokeStyle = '#1a1a1a';
    const { width, height } = context.canvas;
    context.strokeText(amount, width / 2, height / 2, width - 4);
    context.fillStyle = color;
    context.fillText(amount, width / 2, height / 2, width - 4);
  }

  /** 移除浮字，歸還材質使用的共用紋理。 */
  private remove({ sprite, textureKey }: DamageNumber): void {
    sprite.removeFromParent();
    sprite.material.dispose();
    this.textures.release(textureKey);
  }

  /** 清除場上浮字及尚在時間窗內的暴擊記錄。 */
  private clearNumbers(): void {
    for (const number of this.numbers) this.remove(number);
    this.numbers.length = 0;
    this.criticalStarts.length = 0;
  }
}
