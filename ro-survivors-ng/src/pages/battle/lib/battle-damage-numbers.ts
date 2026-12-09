import * as THREE from 'three';
import { DEFAULT_PREFERENCES, type PlayerPreferences } from '@entities/player-settings';
import {
  getSpriteFrameEntry, loadSpriteAsset, resolveManifestIconUrl, resolveManifestSpritePath,
  type AssetManifest, type SpriteAsset,
} from '@shared/lib/assets';
import { formatCompactNumber } from '@shared/lib/number-format';
import type { BattleEvent, DamageNumberSeries } from '../model/battle-state';
import { criticalMonsterHitTier } from './battle-hit-feedback';
import { criticalNumberSymbol, paintCriticalNumberSymbol } from './critical-number-glyphs';
import { DamageNumberTextures, type DamageNumberInk, type DamageNumberSurface } from './damage-number-textures';
import { DamageNumberSpritePool } from './damage-number-sprite-pool';
import type { BattleSpriteBatches } from './battle-sprite-batches';

/** 進入傷害浮字層的傷害或治療事件。 */
type NumberEvent = Extract<BattleEvent, { type: 'damage' | 'heal' }>;

/** 影像合成時使用的顏色與基礎大小。 */
interface CriticalNumberStyle {
  readonly color: string;
  readonly scale: number;
  readonly markCount: number;
}

/** 已配置浮字在當前畫面上的有色區域。 */
interface NumberBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** 疊層繪製所需的紋理與已配置螢幕位置。 */
interface CriticalDraw {
  readonly bounds: NumberBounds;
  readonly image: HTMLCanvasElement;
  readonly scale: number;
  readonly opacity: number;
}

/** 軸心投影後的螢幕位置與像素比例。 */
type ProjectNumber = (x: number, y: number, z: number) => { x: number; y: number; scale: number } | null;

/** 浮字透明度和高度依累計的呈現時間更新。 */
interface DamageNumber {
  readonly sprite: THREE.Sprite;
  startX: number;
  startY: number;
  startZ: number;
  readonly textureKey?: string;
  readonly surface?: DamageNumberSurface;
  pending?: PendingDamageTotal;
  readonly tier: number;
  readonly width: number;
  readonly playerHit?: boolean;
  playerHitLift?: number;
  ink?: DamageNumberInk;
  offset?: readonly [number, number];
  bounds?: NumberBounds;
  ageMs: number;
}

/** 累計只記錄實際命中。各目標的數值與等待時間獨立。 */
interface PendingDamageTotal {
  readonly series: DamageNumberSeries;
  readonly targetId: number;
  readonly firstWasCritical: boolean;
  amount: number;
  hits: number;
  finishAtMs: number;
  nextText: string;
  text?: string;
  finished?: boolean;
  fade?: { readonly phase: 'out' | 'in'; readonly startedAtMs: number };
  flyAtMs?: number;
}

/** 回傳正在繪製的怪物位置，讓待跳出的數字跟隨目標。 */
type ReadNumberTarget = (id: number) => { readonly x: number; readonly y: number; readonly z: number } | undefined;

/** 浮字開關、動態模式、數字格式與品質限制。 */
type NumberPreferences = Pick<PlayerPreferences, 'damageNumbers' | 'straightNumbers' | 'fxQuality' | 'numberDisplay'>;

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
const MAX_GLYPH_ADVANCE = 8;
const CRITICAL_HEIGHT = CRITICAL_CANVAS_HEIGHT * 1.8 / CRITICAL_ATLAS_SCALE;
const CRITICAL_POP_SCALE = 2.125;
// 共用圖集像素。一般浮字每像素的世界尺寸為一階暴擊的 80%。
const NORMAL_PIXEL_SCALE = 0.8 * CRITICAL_HEIGHT / CRITICAL_CANVAS_HEIGHT;
const NORMAL_CANVAS_WIDTH = 80;
const NORMAL_CANVAS_HEIGHT = 40;
const TOTAL_CANVAS_WIDTH = 384;
const TOTAL_COLOR = '#f6ff02';
const TOTAL_FADE_MS = 32;
const TOTAL_HOLD_MS = 80;
const TOTAL_HEAD_LIFT = 92;
const NORMAL_HEIGHT = NORMAL_CANVAS_HEIGHT * NORMAL_PIXEL_SCALE;
const PLAYER_HIT_GAP = 5;
const CRITICAL_GAP = 5;
const CRITICAL_OFFSETS = [
  [0, -1], [-1, 0], [1, 0], [-1, -1], [1, -1], [0, 1], [-1, 1], [1, 1], [0, -2], [-2, 0], [2, 0],
] as const;

/** 取樣暴擊色。第五階以上沿用紅色。 */
function criticalColorIndex(tier: number): number {
  return Math.min(CRITICAL_COLORS.length - 1, Math.max(0, Math.trunc(tier) - 1));
}

/** 回傳階級的視覺樣式。限制字級及驚嘆號，避免極端階級遮住戰鬥畫面。 */
export function criticalNumberStyle(tier: number): CriticalNumberStyle {
  const level = Math.min(MAX_CRITICAL_MARKS, Math.max(1, Math.trunc(tier)));
  return {
    color: CRITICAL_COLORS[criticalColorIndex(level)] ?? CRITICAL_COLORS[0],
    scale: 1 + 0.08 * (Math.min(level, 4) - 1),
    markCount: level === 1 ? 0 : level,
  };
}

/**
 * 取樣傷害浮字的升降、橫移、縮放與淡出，依原作 pJ 的兩種動態模式。
 * 一般傷害傳入階級 0，與暴擊共用同一條拋物線。
 */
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

/** 將貼圖的可見字形寬度轉成世界單位，省略貼圖留白。 */
function visibleNumberWidth({ sprite, ink }: DamageNumber): number {
  const width = (sprite.material.map?.image as HTMLCanvasElement | undefined)?.width;
  return width && ink ? sprite.scale.x * ink.width / width : sprite.scale.x;
}

/** 確認錯開後的浮字仍完整落在看得到的位置。 */
function insideViewport(bounds: NumberBounds, width: number, height: number): boolean {
  return bounds.x - bounds.width / 2 >= 0 && bounds.x + bounds.width / 2 <= width
    && bounds.y - bounds.height / 2 >= 0 && bounds.y + bounds.height / 2 <= height;
}

/** 管理傷害浮字的資源與上限。暴擊的星爆和數字合成至同一張貼圖。 */
export class BattleDamageNumbers {
  private readonly numbers: DamageNumber[] = [];
  private readonly pendingByCast = new Map<DamageNumberSeries, Map<number, DamageNumber>>();
  private readonly criticalStarts: number[] = [];
  private readonly textures = new DamageNumberTextures();
  /** 浮字精靈與材質的重用池，避免大量命中時反覆配置與釋放。 */
  private readonly sprites = new DamageNumberSpritePool();
  private readonly glyphs = new Map<string, HTMLCanvasElement>();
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
    private readonly criticalOnOverlay = false,
    private readonly batches?: BattleSpriteBatches,
  ) {
    this.ready = this.loadArt(manifest);
  }

  /** 關閉浮字或切換數字格式時清除現有浮字，新命中立即採用新設定。 */
  applySettings(preferences: Partial<NumberPreferences>): void {
    const previousDisplay = this.preferences.numberDisplay;
    this.preferences = {
      damageNumbers: preferences.damageNumbers ?? this.preferences.damageNumbers,
      straightNumbers: preferences.straightNumbers ?? this.preferences.straightNumbers,
      fxQuality: preferences.fxQuality ?? this.preferences.fxQuality,
      numberDisplay: preferences.numberDisplay ?? previousDisplay,
    };
    if (!this.preferences.damageNumbers || this.preferences.numberDisplay !== previousDisplay) this.clearNumbers();
  }

  /** 傷害文字共用場上限額。暴擊最多每 50 毫秒建立三張貼圖。 */
  add(event: NumberEvent, color: string, timestamp: number, elapsedMs = 0): void {
    if (!this.preferences.damageNumbers || event.amount <= 0) return;
    const tier = criticalMonsterHitTier(event);
    if (event.type === 'damage' && event.numberSeries && event.numberTargetId !== undefined &&
        this.addToTotal(event, event.numberSeries, event.numberTargetId, tier, elapsedMs)) {
      // 每段暴擊維持原有顏色、星爆和出現頻率。
      if (!tier) return;
    }
    const limit = NUMBER_LIMIT[this.preferences.fxQuality] - (tier ? 0 : CRITICAL_RESERVED);
    if (this.numbers.length >= limit || (tier && !this.allowCritical(timestamp))) return;

    const style = criticalNumberStyle(tier);
    const amount = formatCompactNumber(event.amount, this.preferences.numberDisplay);
    const tint = tier ? style.color : color;
    const markCount = tier ? style.markCount : 0;
    const defaultWidth = tier
      ? (tier > 1 ? HIGH_TIER_CANVAS_WIDTH : CRITICAL_CANVAS_WIDTH)
      : NORMAL_CANVAS_WIDTH;
    // 長整數加寬貼圖，讓同尺度的像素字形在兩種數字格式皆可讀。
    const textWidth = (amount.length * MAX_GLYPH_ADVANCE + markCount * MARK_ADVANCE + 1) * CRITICAL_ATLAS_SCALE;
    const canvasWidth = Math.max(defaultWidth, Math.ceil(textWidth + 4));
    const entry = this.textures.acquire(amount, tint, {
      variant: `${tier}:${Boolean(this.atlas)}`,
      width: canvasWidth,
      height: tier ? CRITICAL_CANVAS_HEIGHT : NORMAL_CANVAS_HEIGHT,
      paint: (context) => this.paintNumber(context, amount, tint, markCount, tier),
    });
    if (!entry) return;
    // 首領貼圖或地形不應擋住浮字；精靈與材質由池重用。
    const sprite = this.sprites.acquire(entry.texture, tier ? 21 : 20);
    const startY = this.heightAt(event.x, event.y) + 60;
    sprite.position.set(event.x, startY, event.y);
    const width = tier ? canvasWidth * 1.8 / CRITICAL_ATLAS_SCALE
      : canvasWidth * NORMAL_PIXEL_SCALE;
    if (tier) sprite.scale.set(width * style.scale, CRITICAL_HEIGHT * style.scale, 1);
    else sprite.scale.set(width, NORMAL_HEIGHT, 1);
    if (!tier || !this.criticalOnOverlay) this.addWorldNumber(sprite);
    this.numbers.push({
      sprite, startX: event.x, startY, startZ: event.y, textureKey: entry.key, tier, width, ink: entry.ink, ageMs: 0,
      playerHit: event.type === 'damage' && event.isPlayerTarget,
    });
  }

  /** 收集同次施放同一目標的累計值。重繪時取最新值，場上已滿時沿用原有浮字限制。 */
  private addToTotal(
    event: Extract<NumberEvent, { type: 'damage' }>, series: DamageNumberSeries, targetId: number,
    tier: number, elapsedMs: number,
  ): boolean {
    let targets = this.pendingByCast.get(series);
    const existing = targets?.get(targetId);
    if (existing?.pending) {
      const pending = existing.pending;
      pending.amount += event.amount;
      pending.hits++;
      pending.finishAtMs = event.numberFinishedAtMs ?? Math.max(pending.finishAtMs, elapsedMs);
      pending.nextText = formatCompactNumber(pending.amount, this.preferences.numberDisplay);
      pending.flyAtMs = undefined;
      existing.startX = event.x;
      existing.startY = this.heightAt(event.x, event.y) + TOTAL_HEAD_LIFT;
      existing.startZ = event.y;
      return true;
    }
    if (event.numberFinishedAtMs !== undefined || this.numbers.length >= NUMBER_LIMIT[this.preferences.fxQuality] - CRITICAL_RESERVED) {
      return false;
    }
    const surface = this.textures.acquireSurface(TOTAL_CANVAS_WIDTH, NORMAL_CANVAS_HEIGHT);
    if (!surface) return false;
    const sprite = this.sprites.acquire(surface.texture, 20);
    const number: DamageNumber = {
      sprite, surface, startX: event.x, startY: this.heightAt(event.x, event.y) + TOTAL_HEAD_LIFT, startZ: event.y,
      tier: 0, width: TOTAL_CANVAS_WIDTH * NORMAL_PIXEL_SCALE, ageMs: 0,
      pending: { series, targetId, firstWasCritical: tier > 0, amount: event.amount,
        hits: 1, finishAtMs: Math.max(series.endsAtMs, elapsedMs),
        nextText: formatCompactNumber(event.amount, this.preferences.numberDisplay) },
    };
    sprite.position.set(number.startX, number.startY, number.startZ);
    sprite.scale.set(number.width, NORMAL_HEIGHT, 1);
    // 首段若為暴擊，先只顯示原有暴擊字。第二段成立時才顯示其累計值。
    sprite.visible = !tier;
    this.paintTotal(number, 'accumulating');
    if (!this.criticalOnOverlay) this.addWorldNumber(sprite);
    this.numbers.push(number);
    if (!targets) {
      targets = new Map();
      this.pendingByCast.set(series, targets);
    }
    targets.set(targetId, number);
    return true;
  }

  /** 重繪累計紋理。累計與總額共用柔和陰影，單段結束時換回一般浮字。 */
  private paintTotal(number: DamageNumber, phase: 'accumulating' | 'finished' | 'single'): void {
    const { surface, pending } = number;
    if (!surface || !pending) return;
    const text = pending.nextText;
    const finished = phase === 'finished';
    const single = phase === 'single';
    if (!single && text === pending.text && finished === pending.finished) return;
    pending.text = text;
    pending.finished = finished;
    const { context, texture } = surface;
    context.clearRect(0, 0, TOTAL_CANVAS_WIDTH, NORMAL_CANVAS_HEIGHT);
    number.ink = this.paintNumber(context, text, finished ? TOTAL_COLOR : '#ffffff', 0, 0, single);
    if (!single) this.paintTotalShadow(context);
    texture.needsUpdate = true;
  }

  /** 以合成後的字形產生柔和陰影，讓像素字、縮寫與備援文字共用相同輪廓。 */
  private paintTotalShadow(context: CanvasRenderingContext2D): void {
    context.save();
    context.globalCompositeOperation = 'destination-over';
    context.shadowColor = '#101420';
    context.shadowBlur = 3;
    context.shadowOffsetX = -context.canvas.width;
    // 把字形副本移出畫布，只將模糊的陰影合成到既有字形後方。
    context.drawImage(context.canvas, context.canvas.width, 0);
    // 補強貼近筆畫的陰影，讓亮雪背景上的字緣保持可辨識。
    context.shadowColor = 'rgba(16, 20, 32, 0.65)';
    context.shadowBlur = 2;
    context.drawImage(context.canvas, context.canvas.width, 0);
    context.restore();
  }

  /** 更新正在顯示的浮字。暫停時傳入零，讓文字停於同一影格。 */
  update(deltaMs: number, reducedMotion: boolean, cameraMatrix: THREE.Matrix4,
    elapsedMs = 0, readTarget?: ReadNumberTarget,
  ): void {
    const [rightX, , rightZ] = cameraMatrix.elements;
    let kept = 0;
    for (const number of this.numbers) {
      const { sprite, tier } = number;
      const { pending } = number;
      if (pending) {
        const target = readTarget?.(pending.targetId);
        if (target) {
          number.startX = target.x;
          number.startY = this.heightAt(target.x, target.z) + TOTAL_HEAD_LIFT;
          number.startZ = target.z;
        }
        const staysAtTarget = pending.hits === 1
          ? elapsedMs < pending.finishAtMs + TOTAL_HOLD_MS
          : this.updateTotalPresentation(number, pending, elapsedMs, reducedMotion);
        if (staysAtTarget) {
          sprite.position.set(number.startX, number.startY, number.startZ);
          this.numbers[kept++] = number;
          continue;
        }
        if (pending.firstWasCritical && pending.hits === 1) {
          this.remove(number);
          continue;
        }
        if (pending.hits === 1) {
          this.paintTotal(number, 'single');
          number.startY += 60 - TOTAL_HEAD_LIFT;
          if (this.criticalOnOverlay) this.addWorldNumber(sprite);
        }
        this.finishTotal(number);
      } else {
        number.ageMs += deltaMs;
      }
      // 一般與暴擊浮字都依原作 pJ 的同一條拋物線移動；只有開啟「直線傷害數字」才直線上飄。
      const pose = criticalNumberPose(number.ageMs, tier, this.preferences.straightNumbers, reducedMotion);
      sprite.position.set(
        number.startX + pose.drift * rightX, number.startY + pose.lift, number.startZ + pose.drift * rightZ,
      );
      if (tier) sprite.scale.set(number.width * pose.scale, CRITICAL_HEIGHT * pose.scale, 1);
      else sprite.scale.set(number.width * pose.scale, NORMAL_HEIGHT * pose.scale, 1);
      sprite.material.opacity = pose.opacity;
      if (sprite.material.opacity > 0) this.numbers[kept++] = number;
      else this.remove(number);
    }
    this.numbers.length = kept;
    for (const number of this.numbers) {
      if (number.playerHit) this.separatePlayerHit(number, cameraMatrix);
    }
  }

  /** 原地淡出後重繪同一張貼圖，讓新舊數字不重疊。總額完整顯示後才開始停留。 */
  private updateTotalPresentation(
    number: DamageNumber, pending: PendingDamageTotal, elapsedMs: number, reducedMotion: boolean,
  ): boolean {
    const { sprite } = number;
    const finished = elapsedMs >= pending.finishAtMs;
    const phase = finished ? 'finished' : 'accumulating';
    if (reducedMotion) {
      pending.fade = undefined;
      sprite.material.opacity = 1;
    } else if (pending.fade?.phase === 'out') {
      const swapAtMs = pending.fade.startedAtMs + TOTAL_FADE_MS;
      if (elapsedMs < swapAtMs) {
        sprite.material.opacity = Math.min(1, (swapAtMs - elapsedMs) / TOTAL_FADE_MS);
        return true;
      }
      this.paintTotal(number, phase);
      pending.fade = { phase: 'in', startedAtMs: swapAtMs };
    }
    if (pending.fade?.phase === 'in') {
      sprite.material.opacity = Math.min(1, (elapsedMs - pending.fade.startedAtMs) / TOTAL_FADE_MS);
      if (sprite.material.opacity < 1) return true;
      pending.fade = undefined;
    }
    if (pending.text !== pending.nextText || pending.finished !== finished) {
      if (!reducedMotion && sprite.visible) {
        pending.fade = { phase: 'out', startedAtMs: elapsedMs };
        return true;
      }
      this.paintTotal(number, phase);
      sprite.visible = true;
    }
    if (!finished) return true;
    pending.flyAtMs ??= elapsedMs + TOTAL_HOLD_MS;
    return elapsedMs < pending.flyAtMs;
  }

  /** 提高被同一處浮字遮住的玩家傷害。這組浮字淡出前保留已取得的高度。 */
  private separatePlayerHit(number: DamageNumber, cameraMatrix: THREE.Matrix4): void {
    const [rightX, rightY, rightZ, , upX, upY, upZ] = cameraMatrix.elements;
    const { sprite } = number;
    const origin = sprite.position;
    const width = visibleNumberWidth(number);
    let lift = number.playerHitLift ?? 0;
    for (const other of this.numbers) {
      if (other.playerHit || other.tier || !other.sprite.visible) continue;
      const position = other.sprite.position;
      const dx = position.x - origin.x, dy = position.y - origin.y, dz = position.z - origin.z;
      const horizontal = dx * rightX + dy * rightY + dz * rightZ;
      const vertical = dx * upX + dy * upY + dz * upZ;
      const halfHeight = (sprite.scale.y + other.sprite.scale.y) / 2;
      if (Math.abs(horizontal) < (width + visibleNumberWidth(other)) / 2 && Math.abs(vertical - lift) < halfHeight) {
        lift = vertical + halfHeight + PLAYER_HIT_GAP;
      }
    }
    if (lift === 0) return;
    number.playerHitLift = lift;
    origin.set(origin.x + upX * lift, origin.y + upY * lift, origin.z + upZ * lift);
  }

  /** 結束頭頂累計；發射時沿用原本取出的精靈與畫布。 */
  private finishTotal(number: DamageNumber): void {
    const { pending } = number;
    if (!pending) return;
    const targets = this.pendingByCast.get(pending.series);
    targets?.delete(pending.targetId);
    if (targets?.size === 0) this.pendingByCast.delete(pending.series);
    number.pending = undefined;
  }

  /** 在攻擊特效上方繪製累計與總額，並避開已配置的暴擊。 */
  drawTotals(ctx: CanvasRenderingContext2D, project: ProjectNumber): void {
    if (!this.numbers.some(({ surface, sprite }) => surface && sprite.visible && !this.isWorldNumber(sprite))) return;
    const criticalBounds: NumberBounds[] = [];
    for (const { tier, bounds } of this.numbers) {
      if (tier && bounds) criticalBounds.push(bounds);
    }
    criticalBounds.sort((a, b) => (b.y - b.height / 2) - (a.y - a.height / 2));
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    for (const { sprite, surface, ink } of this.numbers) {
      if (!surface || !sprite.visible || this.isWorldNumber(sprite)) continue;
      const { x, y, z } = sprite.position;
      const anchor = project(x, y, z);
      if (!anchor) continue;
      const width = sprite.scale.x * anchor.scale;
      const height = sprite.scale.y * anchor.scale;
      const halfInkWidth = width * (ink?.width ?? TOTAL_CANVAS_WIDTH) / (2 * TOTAL_CANVAS_WIDTH);
      const halfInkHeight = height * (ink?.height ?? NORMAL_CANVAS_HEIGHT) / (2 * NORMAL_CANVAS_HEIGHT);
      let centerY = anchor.y;
      for (const bounds of criticalBounds) {
        const top = bounds.y - bounds.height / 2 - CRITICAL_GAP;
        const bottom = bounds.y + bounds.height / 2 + CRITICAL_GAP;
        if (Math.abs(anchor.x - bounds.x) < bounds.width / 2 + halfInkWidth + CRITICAL_GAP &&
            centerY + halfInkHeight > top && centerY - halfInkHeight < bottom) {
          centerY = top - halfInkHeight;
        }
      }
      centerY = Math.max(halfInkHeight, centerY);
      ctx.globalAlpha = sprite.material.opacity;
      ctx.drawImage(surface.context.canvas, anchor.x - width / 2, centerY - height / 2, width, height);
    }
    ctx.restore();
  }

  /** 保留最新命中的位置。較舊的浮字保留可用槽位，擁擠時往鄰近空位讓開。 */
  drawCritical(ctx: CanvasRenderingContext2D, width: number, height: number, project: ProjectNumber): void {
    const placed: CriticalDraw[] = [];
    for (let i = this.numbers.length - 1; i >= 0; i--) {
      const number = this.numbers[i]!;
      const { sprite, tier, ink } = number;
      if (!tier || !ink) continue;
      number.bounds = undefined;
      const anchor = project(sprite.position.x, sprite.position.y, sprite.position.z);
      if (!anchor) continue;
      const image = sprite.material.map!.image as HTMLCanvasElement;
      const scale = anchor.scale * sprite.scale.x / image.width;
      const pixels = tier === 1 ? scale : Math.min(scale, 160 / ink.width, 112 / ink.height,
        width * 0.44 / ink.width, height * 0.27 / ink.height);
      const inkWidth = pixels * ink.width;
      const inkHeight = pixels * ink.height;
      if (inkHeight < 1 || anchor.x + inkWidth / 2 < 0 || anchor.x - inkWidth / 2 > width
        || anchor.y + inkHeight / 2 < 0 || anchor.y - inkHeight / 2 > height) continue;
      const origin = { x: anchor.x, y: anchor.y, width: inkWidth, height: inkHeight };
      const fits = (bounds: NumberBounds) => placed.every(({ bounds: other }) =>
        Math.abs(other.x - bounds.x) >= (other.width + bounds.width) / 2 + CRITICAL_GAP
        || Math.abs(other.y - bounds.y) >= (other.height + bounds.height) / 2 + CRITICAL_GAP);
      const previous = number.offset ?? [0, 0];
      const preferred = { ...origin, x: origin.x + previous[0], y: origin.y + previous[1] };
      if (fits(preferred) && (previous[0] === 0 && previous[1] === 0 || insideViewport(preferred, width, height))) {
        number.bounds = preferred;
      } else {
        // 使用畫面座標確保鏡頭旋轉後仍能錯開。排滿時保留最新且可讀的浮字。
        for (const [column, row] of CRITICAL_OFFSETS) {
          const offsetX = column * (inkWidth + CRITICAL_GAP);
          const offsetY = row * (inkHeight + CRITICAL_GAP);
          const candidate = { ...origin, x: origin.x + offsetX, y: origin.y + offsetY };
          if (!insideViewport(candidate, width, height) || !fits(candidate)) continue;
          number.offset = [offsetX, offsetY];
          number.bounds = candidate;
          break;
        }
      }
      if (number.bounds) placed.push({ bounds: number.bounds, image, scale: pixels, opacity: sprite.material.opacity });
    }
    if (placed.length === 0) return;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    // 配置位置時從新到舊。繪製時反向，讓新浮字最後上色。
    for (let i = placed.length - 1; i >= 0; i--) {
      const { bounds, image, scale, opacity } = placed[i]!;
      const w = image.width * scale;
      const h = image.height * scale;
      ctx.globalAlpha = opacity;
      ctx.drawImage(image, bounds.x - w / 2, bounds.y - h / 2, w, h);
    }
    ctx.restore();
  }

  /** 只檢查提示左右範圍內的浮字，將提示放到不重疊的上方空間。 */
  clearNoticeY(
    x: number, y: number, width: number, height: number,
    project: ProjectNumber,
  ): number {
    const intervals: { top: number; bottom: number }[] = [];
    for (const { sprite, tier, bounds, surface, ink } of this.numbers) {
      if (!sprite.visible) continue;
      if (tier && this.criticalOnOverlay) {
        if (bounds && Math.abs(x - bounds.x) <= (width + bounds.width) / 2) {
          const top = bounds.y - bounds.height / 2 - 2;
          if (top < y) intervals.push({ top, bottom: bounds.y + bounds.height / 2 + 2 });
        }
        continue;
      }
      const center = project(sprite.position.x, sprite.position.y, sprite.position.z);
      const spriteWidth = surface && ink ? sprite.scale.x * ink.width / TOTAL_CANVAS_WIDTH : sprite.scale.x;
      const spriteHeight = surface && ink ? sprite.scale.y * ink.height / NORMAL_CANVAS_HEIGHT : sprite.scale.y;
      if (!center || Math.abs(x - center.x) > (width + spriteWidth * center.scale) / 2) continue;
      const halfHeight = spriteHeight * center.scale / 2;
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
    this.sprites.dispose();
    this.textures.dispose();
    this.glyphs.clear();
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

  /** 讀取所有浮字共用的數字圖集與暴擊星爆。 */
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
  }

  /** 共用著色圖集。累計與總額使用去除原圖黑色描邊的版本。 */
  private tintedGlyphs(color: string, outlined: boolean): HTMLCanvasElement | undefined {
    const image = this.atlas?.image;
    if (!image) return undefined;
    const key = outlined ? color : `plain:${color}`;
    const cached = this.glyphs.get(key);
    if (cached) return cached;
    const tinted = document.createElement('canvas');
    tinted.width = image.width;
    tinted.height = image.height;
    const context = tinted.getContext('2d');
    if (!context) return undefined;
    context.drawImage(image, 0, 0);
    if (!outlined) {
      try {
        const pixels = context.getImageData(0, 0, image.width, image.height);
        for (let i = 0; i < pixels.data.length; i += 4) {
          if ((pixels.data[i]! | pixels.data[i + 1]! | pixels.data[i + 2]!) === 0) pixels.data[i + 3] = 0;
        }
        context.putImageData(pixels, 0, 0);
      } catch {
        return undefined;
      }
    }
    context.globalCompositeOperation = outlined ? 'multiply' : 'source-in';
    context.fillStyle = color;
    context.fillRect(0, 0, image.width, image.height);
    if (outlined) {
      context.globalCompositeOperation = 'destination-in';
      context.drawImage(image, 0, 0);
    }
    this.glyphs.set(key, tinted);
    return tinted;
  }

  /** 合成浮字。暴擊另加星爆和階級記號，並以可見尺寸判斷重疊。 */
  private paintNumber(
    context: CanvasRenderingContext2D, amount: string, color: string, markCount: number, tier: number,
    outlined = true,
  ): DamageNumberInk {
    const glyphs = this.tintedGlyphs(color, outlined);
    const data = this.atlas?.data;
    const burst = tier ? this.burst : undefined;
    const characters = data ? Array.from(amount, (character) => {
      const rows = criticalNumberSymbol(character);
      if (rows) return { rows, width: rows[0].length + 2, height: 11 };
      const entry = getSpriteFrameEntry(data, 'a0', 0, Number(character));
      const frame = entry && data.frames[entry[0]];
      return frame && { frame, width: frame[2], height: frame[3] };
    }).filter((character) => character !== undefined) : [];
    const hasGlyphs = glyphs && characters.length === amount.length;
    const amountWidth = hasGlyphs ? characters.reduce((sum, { width }) => sum + width - 1, 1) : amount.length * 8;
    const width = amountWidth + markCount * MARK_ADVANCE;
    const centerX = context.canvas.width / 2;
    const centerY = context.canvas.height / 2;
    const burstWidth = burst ? Math.max(burst.width * 0.55, amountWidth + 14) / (tier > 1 ? 1.12 : 1) : 0;
    const burstHeight = burst ? burstWidth * burst.height / burst.width : 0;
    const scale = Math.min(CRITICAL_ATLAS_SCALE, (context.canvas.width - 4) / Math.max(1, width));
    const burstScale = burst
      ? Math.min(scale, (context.canvas.width - 4) / burstWidth, (context.canvas.height - 4) / burstHeight)
      : 0;
    if (burst) {
      context.imageSmoothingEnabled = false;
      context.drawImage(burst, centerX - burstWidth * burstScale / 2, centerY - burstHeight * burstScale / 2,
        burstWidth * burstScale, burstHeight * burstScale);
    }
    if (!hasGlyphs) {
      const text = amount + '!'.repeat(markCount);
      this.paintText(context, text, color, outlined);
      return {
        width: Math.max(burstWidth * burstScale, Math.min(context.canvas.width, text.length * 17 + 4)),
        height: Math.max(burstHeight * burstScale, 32),
      };
    }
    context.imageSmoothingEnabled = false;
    let x = Math.round(centerX - width * scale / 2);
    for (const character of characters) {
      const { width, height } = character;
      const y = Math.round(centerY - height * scale / 2);
      if ('rows' in character && character.rows) {
        paintCriticalNumberSymbol(context, character.rows, x, y, scale, color, outlined);
      } else if (character.frame) {
        const [sx, sy] = character.frame;
        context.drawImage(glyphs, sx, sy, width, height, x, y, width * scale, height * scale);
      }
      x += (width - 1) * scale;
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
    return {
      width: Math.max((width + 2) * scale, burstWidth * burstScale) + 2,
      height: Math.max(Math.max(11, ...characters.map(({ height }) => height)) * scale, burstHeight * burstScale) + 2,
    };
  }

  /** 在圖集載入前或載入失敗時，以相同色彩和符號顯示浮字。 */
  private paintText(context: CanvasRenderingContext2D, amount: string, color: string, outlined: boolean): void {
    context.font = '900 28px Nunito, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.lineWidth = 4;
    context.strokeStyle = '#1a1a1a';
    const { width, height } = context.canvas;
    if (outlined) context.strokeText(amount, width / 2, height / 2, width - 4);
    context.fillStyle = color;
    context.fillText(amount, width / 2, height / 2, width - 4);
  }

  /** 將浮字加入 WebGL 繪製層。獨立使用時可直接加入場景。 */
  private addWorldNumber(sprite: THREE.Sprite): void {
    if (this.batches) this.batches.addNumber(sprite);
    else this.scene.add(sprite);
  }

  /** 區分 WebGL 浮字與畫在攻擊特效上方的 Canvas 2D 累計數字。 */
  private isWorldNumber(sprite: THREE.Sprite): boolean {
    return this.batches?.has(sprite) ?? Boolean(sprite.parent);
  }

  /** 移除浮字：精靈放回重用池，只歸還共用的紋理。 */
  private remove(number: DamageNumber): void {
    this.finishTotal(number);
    this.batches?.remove(number.sprite);
    this.sprites.release(number.sprite);
    if (number.textureKey) this.textures.release(number.textureKey);
    if (number.surface) this.textures.releaseSurface(number.surface);
  }

  /** 清除場上浮字及尚在時間窗內的暴擊記錄。 */
  clearNumbers(): void {
    for (const number of this.numbers) this.remove(number);
    this.numbers.length = 0;
    this.criticalStarts.length = 0;
  }
}
