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
import { DamageTotalGrid, type DamageTotalPlacement } from './damage-total-grid';
import type { BattleSpriteBatches } from './battle-sprite-batches';

/** 進入傷害浮字層的傷害或治療事件。 */
type NumberEvent = Extract<BattleEvent, { type: 'damage' | 'heal' }>;

/** 影像合成時使用的顏色與基礎大小。 */
interface CriticalNumberStyle {
  readonly color: string;
  readonly scale: number;
  readonly markCount: number;
}

/** 取樣後的浮字動畫值，可跨浮字重用。 */
interface DamageNumberPose {
  lift: number;
  drift: number;
  scale: number;
  opacity: number;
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

/** 傷害浮字可重用的投影結果。座標與比例皆使用 CSS 像素。 */
export interface ProjectedDamageNumber {
  x: number;
  y: number;
  scale: number;
}

/** 投影至疊層。傳入緩衝區時由呼叫者持有結果。 */
type ProjectNumber = (x: number, y: number, z: number, out?: ProjectedDamageNumber) => ProjectedDamageNumber | null;

/** 浮字透明度和高度依累計的呈現時間更新。 */
interface DamageNumber {
  readonly sprite: THREE.Sprite;
  startX: number;
  groundY: number;
  startZ: number;
  readonly textureKey?: string;
  readonly surface?: DamageNumberSurface;
  pending?: PendingDamageTotal;
  readonly tier: number;
  readonly width: number;
  readonly height: number;
  readonly velocityX?: number;
  readonly playerHit?: boolean;
  playerHitLift?: number;
  /** 同一位置連續跳出時累積的抬升量，讓連擊形成上飄的階梯。 */
  stackLift?: number;
  ink?: DamageNumberInk;
  offset?: readonly [number, number];
  bounds?: NumberBounds;
  ageMs: number;
  travelMs: number;
  bump: number;
}

/** 累計依施放與目標區分。原作的星爆一旦出現就保留到這個浮字離場。 */
interface PendingDamageTotal extends DamageTotalPlacement {
  readonly series: DamageNumberSeries;
  readonly targetId: number;
  amount: number;
  lastHit: number;
  color: string;
  elementMult: number;
  hits: number;
  finishAtMs: number;
  critical: boolean;
  released?: boolean;
  screenX: number;
  screenY: number;
  screenScale: number;
  drawnY: number;
  stacked: boolean;
}

/** 一輪施放對單一目標的累計統計，供頭頂總和與回音浮字使用。 */
interface SeriesTotalStats {
  hits: number;
  sum: number;
  lastAmount: number;
  lastX: number;
  lastY: number;
  lastColor: string;
  lastCritical: boolean;
}

/** 回傳正在繪製的怪物位置，讓待跳出的數字跟隨目標。 */
type ReadNumberTarget = (id: number) => { readonly x: number; readonly y: number; readonly z: number } | undefined;

/** 浮字開關、動態模式、數字格式與品質限制。 */
type NumberPreferences = Pick<PlayerPreferences,
  'damageNumbers' | 'straightNumbers' | 'fxQuality' | 'numberDisplay' | 'comboSummaryOnly'>;

// 暴擊色階的錨點：最黃 → 橘 → 最紅。字級與記號不隨階級變化，只換顏色。
const CRITICAL_COLOR_STOPS = ['#ffe066', '#ffc052', '#ff9f3d', '#ff7d49', '#ff5a55'] as const;
const MAX_CRITICAL_TIERS = 8;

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
const START_LIFT = 60;
const MAX_NUMBER_PIXEL_SCALE = 2.5;
const TOTAL_COLOR = '#ffe066';
const TOTAL_HOLD_MS = 80;
/**
 * 連擊總和的字級：固定比暴擊大一點，且不畫暴擊星爆。
 * 使用者：「連擊累計的字型應該比暴擊大一點，然後不管連擊有沒有含暴擊，
 * 都不要加暴擊的外框，因為這只是連擊統計而已。」
 */
/** 連擊階梯的判定半徑（世界單位）與可被推的數字年齡上限。 */
const STACK_PUSH_RADIUS = 96;
const STACK_PUSH_MAX_AGE_MS = 1000;

/**
 * 連擊總和的字形倍率上限。總和貼圖是 384×96 的大畫布，原本沿用暴擊的 2.4 倍，
 * 筆畫只佔畫布 1/4（換算後只比一般浮字大 1.5 倍，看起來幾乎一樣大）。
 * 使用者：「連擊浮字沒有比一般浮字大，兩者是差不多的。」
 */
const TOTAL_GLYPH_MAX_SCALE = 3.4;

/** 每次命中對連擊總和的放大倍率；不衰減，加過一次就維持。 */
const TOTAL_HIT_BUMP = 1.35;
const TOTAL_PIXEL_SCALE = CRITICAL_HEIGHT / CRITICAL_CANVAS_HEIGHT * 1.2;
const TOTAL_HEAD_LIFT = 130;
const NORMAL_HEIGHT = NORMAL_CANVAS_HEIGHT * NORMAL_PIXEL_SCALE;
const PLAYER_HIT_GAP = 5;
const TOTAL_STACK_GAP = 3;
const STACK_MAX_INK_WIDTH = 120;
const STACK_MAX_INK_HEIGHT = 52;
const CRITICAL_GAP = 5;
const CRITICAL_OFFSETS = [
  [0, -1], [-1, 0], [1, 0], [-1, -1], [1, -1], [0, 1], [-1, 1], [1, 1], [0, -2], [-2, 0], [2, 0],
] as const;

/** 兩個十六進位色碼之間的線性插值。 */
function mixHexColor(from: string, to: string, ratio: number): string {
  const channel = (hex: string, index: number) => Number.parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16);
  const mixed = [0, 1, 2].map((index) => Math.round(channel(from, index) + (channel(to, index) - channel(from, index)) * ratio));
  return `#${mixed.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * 取樣暴擊色：第一階最黃，階級越高越偏紅，最高階為紅色。
 * 只換顏色，字級與驚嘆號不再隨階級變化（使用者：「字級固定、也不要有記號，
 * 就單純顏色不一樣就好，最高級是紅色」）。
 */
function criticalColor(tier: number): string {
  const level = Math.min(MAX_CRITICAL_TIERS, Math.max(1, Math.trunc(tier)));
  const stops = CRITICAL_COLOR_STOPS.length - 1;
  const position = (level - 1) / Math.max(1, MAX_CRITICAL_TIERS - 1) * stops;
  const low = Math.min(stops, Math.floor(position));
  const high = Math.min(stops, low + 1);
  return mixHexColor(CRITICAL_COLOR_STOPS[low]!, CRITICAL_COLOR_STOPS[high]!, position - low);
}

/** 回傳階級的視覺樣式。字級固定、不加記號，只有顏色由黃轉紅。 */
export function criticalNumberStyle(tier: number): CriticalNumberStyle {
  return { color: criticalColor(tier), scale: 1, markCount: 0 };
}

/**
 * 取樣傷害浮字的升降、橫移、縮放與淡出，依原作 pJ 的兩種動態模式。
 * 一般傷害傳入階級 0，與暴擊共用同一條拋物線。
 */
export function criticalNumberPose(
  ageMs: number, tier: number, straight: boolean, reducedMotion: boolean,
  velocityX = 0, travelMs = ageMs,
  out: DamageNumberPose = { lift: 0, drift: 0, scale: 1, opacity: 1 },
  /** 連擊總和起飛時不做進場彈大，避免停留中突然脹大。 */
  pop = true,
): DamageNumberPose {
  const progress = Math.min(1, Math.max(0, ageMs) / (straight ? 900 : 1500));
  const lift = straight
    ? 0.06 * travelMs
    : 140 * Math.sin(1.5 * Math.PI * progress) - 290 * progress;
  out.lift = reducedMotion ? 0 : lift;
  out.drift = reducedMotion ? 0 : straight ? velocityX * travelMs / 1000 : 260 * progress;
  out.scale = straight || reducedMotion || !pop ? 1 : CRITICAL_POP_SCALE * (1 - progress);
  out.opacity = straight ? Math.min(1, (1 - progress) / 0.4) : 1 - progress;
  return out;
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
  /** 每次施放對每個目標的累計次數與總和，用來決定何時顯示頭頂的總和數字。 */
  private readonly seriesTotals = new Map<DamageNumberSeries, Map<number, SeriesTotalStats>>();
  private readonly pose: DamageNumberPose = { lift: 0, drift: 0, scale: 1, opacity: 1 };
  private readonly noticeTops = new Float64Array(NUMBER_LIMIT.high);
  private readonly noticeBottoms = new Float64Array(NUMBER_LIMIT.high);
  private readonly totalGrid = new DamageTotalGrid(NUMBER_LIMIT.high);
  private readonly projectedTotal: ProjectedDamageNumber = { x: 0, y: 0, scale: 0 };
  private readonly totalCriticalBounds: (NumberBounds | undefined)[] = new Array(NUMBER_LIMIT.high);
  private totalCriticalCount = 0;
  private totalDeltaMs = 0;
  private totalReducedMotion = false;
  private readonly criticalStarts: number[] = [];
  private readonly randomWord = new Uint32Array(1);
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
      comboSummaryOnly: preferences.comboSummaryOnly ?? this.preferences.comboSummaryOnly,
      fxQuality: preferences.fxQuality ?? this.preferences.fxQuality,
      numberDisplay: preferences.numberDisplay ?? previousDisplay,
    };
    if (!this.preferences.damageNumbers || this.preferences.numberDisplay !== previousDisplay) this.clearNumbers();
  }

  /** 傷害文字共用場上限額。暴擊最多每 50 毫秒建立三張貼圖。 */
  add(event: NumberEvent, color: string, timestamp: number, elapsedMs = 0): void {
    if (!this.preferences.damageNumbers || event.amount <= 0) return;
    const tier = criticalMonsterHitTier(event);
    // 原作每一擊都各自跳出並往上飄，累計總和另外顯示在頭頂，
    // 因此這裡不再把多段命中合併成同一個浮字。
    const seriesEvent = event.type === 'damage' && event.numberSeries !== undefined &&
      event.numberTargetId !== undefined;
    if (seriesEvent) {
      this.addToTotal(event, event.numberSeries!, event.numberTargetId!, color, tier > 0, elapsedMs);
      // 「多段只顯示累加統計」開啟時，多段命中不再逐擊各跳一個數字，只留頭頂的總和。
      if (this.preferences.comboSummaryOnly) return;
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
    const groundY = this.heightAt(event.x, event.y);
    sprite.position.set(event.x, groundY + START_LIFT, event.y);
    const width = tier ? canvasWidth * 1.8 / CRITICAL_ATLAS_SCALE
      : canvasWidth * NORMAL_PIXEL_SCALE;
    if (tier) sprite.scale.set(width * style.scale, CRITICAL_HEIGHT * style.scale, 1);
    else sprite.scale.set(width, NORMAL_HEIGHT, 1);
    if (!tier || !this.criticalOnOverlay) this.addWorldNumber(sprite);
    if (event.type !== 'damage' || !event.isPlayerTarget) this.liftStackAt(event.x, event.y);
    this.numbers.push({
      sprite, startX: event.x, groundY, startZ: event.y, textureKey: entry.key, tier, width, ink: entry.ink,
      height: tier ? CRITICAL_HEIGHT : NORMAL_HEIGHT,
      velocityX: this.straightVelocity(), ageMs: 0, travelMs: 0, bump: 1,
      playerHit: event.type === 'damage' && event.isPlayerTarget,
    });
  }

  /**
   * 同一位置連續跳出時，把還在場上的舊數字往上推一行。
   * 少了這一步，多段命中的數字會疊在同一點上，看起來像一團字而不是原作那種
   * 一階一階往上飄的連擊。
   */
  private liftStackAt(x: number, y: number): void {
    const step = NORMAL_HEIGHT + 4;
    for (const other of this.numbers) {
      // 玩家受傷浮字有自己的錯開規則，不參與連擊階梯。
      if (other.pending || other.playerHit || other.ageMs > STACK_PUSH_MAX_AGE_MS) continue;
      // 用畫面上的實際位置比對：目標邊打邊移動時，命中點和舊數字的位置會不同，
      // 只比命中點會漏掉正在飄的數字，看起來就時好時壞。
      const position = other.sprite.position;
      if (Math.hypot(position.x - x, position.z - y) > STACK_PUSH_RADIUS) continue;
      other.stackLift = Math.min((other.stackLift ?? 0) + step, step * 6);
    }
  }

  /** 每個直線浮字取一次呈現層速度，與模擬的亂數序列分開。 */
  private straightVelocity(): number | undefined {
    if (!this.preferences.straightNumbers) return undefined;
    return (globalThis.crypto.getRandomValues(this.randomWord)[0]! / 2 ** 32 - 0.5) * 40;
  }

  /** 二連矢後段沿用原浮字。視覺變動由顯示層亂數決定。 */
  addEcho(series: DamageNumberSeries, targetId: number, elapsedMs: number): void {
    if (!this.preferences.damageNumbers) return;
    const random = globalThis.crypto.getRandomValues(this.randomWord)[0]! / 2 ** 32;
    const number = this.pendingByCast.get(series)?.get(targetId);
    const pending = number?.pending;
    if (number && pending && pending.lastHit > 0) {
      const amount = Math.max(1, Math.round(pending.lastHit * (0.9 + random * 0.2)));
      pending.finishAtMs = Math.max(pending.finishAtMs, elapsedMs);
      this.advanceTotal(number, pending, amount);
      return;
    }
    // 還沒形成累計（單擊或少於兩擊）時，回音照樣在最後一擊的位置跳一個數字。
    const stats = this.seriesTotals.get(series)?.get(targetId);
    if (!stats) return;
    const amount = Math.max(1, Math.round(stats.lastAmount * (0.9 + random * 0.2)));
    this.add({
      type: 'damage', x: stats.lastX, y: stats.lastY, amount, crit: false,
      skillId: '', isPlayerTarget: false,
    }, stats.lastColor, 0, elapsedMs);
  }

  /** 原作沿用同一個浮字的錨點與水平速度，命中時立即更新數字。 */
  private addToTotal(
    event: Extract<NumberEvent, { type: 'damage' }>, series: DamageNumberSeries, targetId: number,
    color: string, critical: boolean, elapsedMs: number,
  ): boolean {
    let perTarget = this.seriesTotals.get(series);
    if (!perTarget) {
      perTarget = new Map();
      this.seriesTotals.set(series, perTarget);
    }
    const stats = perTarget.get(targetId) ?? {
      hits: 0, sum: 0, lastAmount: 0, lastX: event.x, lastY: event.y, lastColor: color, lastCritical: false,
    };
    stats.hits += 1;
    stats.sum += event.amount;
    stats.lastAmount = event.amount;
    stats.lastX = event.x;
    stats.lastY = event.y;
    stats.lastColor = color;
    stats.lastCritical ||= critical;
    perTarget.set(targetId, stats);

    const targets = this.pendingByCast.get(series);
    const existing = targets?.get(targetId);
    if (existing?.pending) {
      const pending = existing.pending;
      pending.lastHit = event.amount;
      pending.color = color;
      pending.elementMult = event.numberElementMult ?? 1;
      pending.critical ||= critical;
      pending.finishAtMs = event.numberFinishedAtMs !== undefined && !series.echoesOnDeadTarget
        ? event.numberFinishedAtMs : Math.max(pending.finishAtMs, elapsedMs);
      this.advanceTotal(existing, pending, stats.sum - pending.amount);
      return true;
    }
    // 第一擊只讓各自的浮字跳出；第二擊起才在頭頂另外顯示累計總和。
    if (stats.hits < 2 ||
        (event.numberFinishedAtMs !== undefined && !series.echoesOnDeadTarget) ||
        this.numbers.length >= NUMBER_LIMIT[this.preferences.fxQuality] - CRITICAL_RESERVED) {
      return false;
    }
    this.dropReleasedTotals(targetId);
    const surface = this.textures.acquireSurface(TOTAL_CANVAS_WIDTH, CRITICAL_CANVAS_HEIGHT);
    if (!surface) return false;
    const sprite = this.sprites.acquire(surface.texture, 20);
    // 總和固定用同一個字級，含暴擊也不再放大。
    const pixelScale = TOTAL_PIXEL_SCALE;
    const pending: PendingDamageTotal = {
      series, targetId, critical, amount: stats.sum, hits: stats.hits, lastHit: event.amount,
      color, elementMult: event.numberElementMult ?? 1,
      finishAtMs: Math.max(series.endsAtMs, elapsedMs),
      column: Number.NaN, row: Number.NaN, layer: -1, offsetY: 0,
      screenX: 0, screenY: 0, screenScale: 0, drawnY: 0, stacked: false,
    };
    const number: DamageNumber = {
      sprite, surface, startX: event.x, groundY: this.heightAt(event.x, event.y), startZ: event.y,
      tier: 0, width: TOTAL_CANVAS_WIDTH * pixelScale, height: CRITICAL_CANVAS_HEIGHT * pixelScale,
      // 總和從第 2 擊才出現，建立時就套用命中放大。
      velocityX: this.straightVelocity(), ageMs: 0, travelMs: 0, bump: TOTAL_HIT_BUMP, pending,
    };
    sprite.position.set(number.startX, number.groundY + START_LIFT, number.startZ);
    sprite.scale.set(number.width, number.height, 1);
    this.paintTotal(number, pending);
    if (!this.criticalOnOverlay) this.addWorldNumber(sprite);
    this.numbers.push(number);
    let created = targets;
    if (!created) {
      created = new Map();
      this.pendingByCast.set(series, created);
    }
    created.set(targetId, number);
    return true;
  }

  /**
   * 收掉同一目標上已經跳完、只剩淡出的累計浮字。
   * 少了這一步，新一輪累計（含下一輪施放）會與淡出中的舊數字同時出現在頭頂，
   * 看起來就像「字跳完之後又冒出一個」。
   */
  private dropReleasedTotals(targetId: number): void {
    for (const targets of this.pendingByCast.values()) {
      const stale = targets.get(targetId);
      if (!stale?.pending?.released) continue;
      const index = this.numbers.indexOf(stale);
      if (index >= 0) this.numbers.splice(index, 1);
      this.remove(stale);
    }
  }

  private advanceTotal(number: DamageNumber, pending: PendingDamageTotal, amount: number): void {
    if (pending.released && pending.hits === 1 && this.criticalOnOverlay) {
      this.batches?.remove(number.sprite);
      number.sprite.removeFromParent();
    }
    pending.amount += amount;
    pending.hits++;
    pending.released = false;
    number.ageMs = Math.min(number.ageMs, 150);
    number.bump = TOTAL_HIT_BUMP;
    this.paintTotal(number, pending);
  }

  /** 依原作 setValue 更新色調與星爆，保留圖集自帶的描邊。 */
  private paintTotal(number: DamageNumber, pending: PendingDamageTotal): void {
    const { context, texture } = number.surface!;
    const { color } = pending;
    // 原作把累計總和畫成亮黃，只有屬性倍率才改用弱點、抗性色票。
    // 連擊總和一律亮黃：先前依屬性倍率改成橘/淺灰時，淺灰在畫面上看起來像白色。
    const tint = TOTAL_COLOR;
    const amount = formatCompactNumber(pending.amount, this.preferences.numberDisplay);
    context.clearRect(0, 0, context.canvas.width, context.canvas.height);
    // 連擊總和只是統計數字：不畫暴擊星爆，也不加驚嘆號。
    number.ink = this.paintNumber(context, amount, tint, 0, 0, TOTAL_GLYPH_MAX_SCALE);
    texture.needsUpdate = true;
  }

  /** 更新浮字軌跡。focalLengthPx 用來重現原作按地面深度限制螢幕比例的規則。 */
  update(deltaMs: number, reducedMotion: boolean, cameraMatrix: THREE.Matrix4,
    elapsedMs = 0, readTarget?: ReadNumberTarget, focalLengthPx = 0,
    liftScale = 1 / Math.max(0.5, cameraMatrix.elements[5]),
  ): void {
    this.totalDeltaMs = deltaMs;
    this.totalReducedMotion = reducedMotion;
    const [rightX, rightY, rightZ, , , , , , backX, backY, backZ, , eyeX, eyeY, eyeZ] = cameraMatrix.elements;
    const scaleLimitDepth = focalLengthPx / MAX_NUMBER_PIXEL_SCALE;
    let kept = 0;
    for (const number of this.numbers) {
      const { sprite, tier, pending, width, height, velocityX } = number;
      let animationDeltaMs = deltaMs;
      if (pending && !pending.released) {
        const holding = reducedMotion
          ? this.holdReducedTotal(number, pending, elapsedMs, readTarget)
          : this.holdNormalTotal(number, pending, elapsedMs, readTarget);
        if (holding) {
          this.numbers[kept++] = number;
          continue;
        }
        // 頭頂停留時間結束的這一幀，以完整不透明度開始淡出。
        if (reducedMotion) animationDeltaMs = 0;
      }
      number.ageMs += animationDeltaMs;
      number.travelMs += animationDeltaMs;
      // 命中的放大倍率不衰減：連擊總和加一次就固定維持放大後的字級。
      const isTotal = pending !== undefined && pending.hits > 1;
      const pose = criticalNumberPose(
        number.ageMs, tier, velocityX !== undefined, reducedMotion, velocityX, number.travelMs, this.pose,
        !isTotal,
      );
      const { startX, groundY, startZ } = number;
      const baseLift = pending && pending.hits > 1 ? TOTAL_HEAD_LIFT : START_LIFT;
      const liftedY = (baseLift + pose.lift) * (reducedMotion ? 1 : liftScale);
      const groundDepth = (eyeX - startX) * backX + (eyeY - groundY) * backY + (eyeZ - startZ) * backZ;
      const liftedDepth = groundDepth - liftedY * backY;
      // 原作先投影垂直位移，再按地面像素比例做水平位移和縮放。
      const relativeScale = !reducedMotion && groundDepth > 1 && liftedDepth > 1
        ? liftedDepth / Math.max(groundDepth, scaleLimitDepth) : 1;
      const drift = pose.drift * relativeScale;
      const scale = pose.scale * relativeScale * (reducedMotion ? 1 : number.bump);
      const stackLift = number.stackLift ?? 0;
      sprite.position.set(
        startX + drift * rightX, groundY + liftedY + stackLift + drift * rightY, startZ + drift * rightZ,
      );
      sprite.scale.set(width * scale, height * scale, 1);
      sprite.material.opacity = pose.opacity;
      if (pose.opacity > 0) this.numbers[kept++] = number;
      else this.remove(number);
    }
    this.numbers.length = kept;
    for (const number of this.numbers) {
      if (number.playerHit) this.separatePlayerHit(number, cameraMatrix);
    }
  }

  /**
   * 一般動態模式的累計浮字在最後一擊後先停在目標頭頂，維持全不透明，
   * 之後才播放原本 1500 毫秒的上飄與淡出。單擊浮字不套用，避免一般傷害延後消失。
   */
  private holdNormalTotal(
    number: DamageNumber, pending: PendingDamageTotal, elapsedMs: number, readTarget?: ReadNumberTarget,
  ): boolean {
    if (pending.hits < 2) return false;
    if (elapsedMs >= pending.finishAtMs) {
      pending.released = true;
      number.ageMs = 0;
      return false;
    }
    // 目標在兩次命中之間移動時，累計跟著目標更新位置；停留高度與釋放後的
    // 第一幀一致，避免開始上飄時位置跳動。
    const target = readTarget?.(pending.targetId);
    if (target) {
      number.startX = target.x;
      number.groundY = this.heightAt(target.x, target.z);
      number.startZ = target.z;
    }
    const { sprite } = number;
    sprite.position.set(number.startX, number.groundY + TOTAL_HEAD_LIFT, number.startZ);
    // 命中時的放大也套用在停留中的總和；倍率不衰減，加過一次就維持。
    sprite.scale.set(number.width * number.bump, number.height * number.bump, 1);
    sprite.material.opacity = 1;
    return true;
  }

  /** 減少動態效果時，累計留在目標頭頂，結束後只淡出。 */
  private holdReducedTotal(
    number: DamageNumber, pending: PendingDamageTotal, elapsedMs: number, readTarget?: ReadNumberTarget,
  ): boolean {
    if (elapsedMs >= pending.finishAtMs + TOTAL_HOLD_MS) {
      pending.released = true;
      number.ageMs = 0;
      if (pending.hits === 1 && !pending.critical && this.criticalOnOverlay) this.addWorldNumber(number.sprite);
      return false;
    }
    const target = readTarget?.(pending.targetId);
    if (target) {
      number.startX = target.x;
      number.groundY = this.heightAt(target.x, target.z);
      number.startZ = target.z;
    }
    const { sprite } = number;
    sprite.position.set(number.startX, number.groundY + TOTAL_HEAD_LIFT, number.startZ);
    sprite.scale.set(number.width * number.bump, number.height * number.bump, 1);
    sprite.material.opacity = 1;
    return true;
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
    // 施放結束就丟掉統計，避免長時間戰鬥累積每一輪施放的參照。
    this.seriesTotals.delete(pending.series);
    number.pending = undefined;
  }

  /** 在攻擊特效上方繪製累計。單次命中維持原位置，多段命中才受分格上限限制。 */
  drawTotals(
    ctx: CanvasRenderingContext2D, project: ProjectNumber, viewWidth: number, viewHeight: number,
  ): void {
    if (!this.criticalOnOverlay || this.numbers.length === 0) return;
    this.totalGrid.begin();
    let painting = false;
    for (let index = 0; index < this.numbers.length; index++) {
      const number = this.numbers[index]!;
      const { sprite, surface, pending, ink } = number;
      if (!surface || !sprite.visible || this.isWorldNumber(sprite)) continue;
      if (!painting) {
        this.collectTotalCriticalBounds();
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        painting = true;
      }
      const { x, y, z } = sprite.position;
      const anchor = project(x, y, z, this.projectedTotal);
      if (!pending || pending.hits < 2) {
        if (anchor) this.drawTotal(ctx, number, anchor.x, anchor.y, anchor.scale);
        continue;
      }
      if (!anchor) {
        pending.layer = -1;
        continue;
      }
      const halfWidth = sprite.scale.x * anchor.scale * (ink?.width ?? TOTAL_CANVAS_WIDTH) / (2 * TOTAL_CANVAS_WIDTH);
      const halfHeight = this.totalHalfInkHeight(number, anchor.scale);
      if (anchor.x + halfWidth < 0 || anchor.x - halfWidth > viewWidth ||
          anchor.y + halfHeight < 0 || anchor.y - halfHeight > viewHeight) {
        pending.layer = -1;
        continue;
      }
      pending.screenX = anchor.x;
      pending.screenY = anchor.y;
      pending.screenScale = anchor.scale;
      this.totalGrid.offer(index, pending, anchor.x, anchor.y, pending.amount);
    }

    if (!painting) return;
    const count = this.totalGrid.settle(this.totalDeltaMs, this.totalReducedMotion);
    let lowerInkTop = Infinity;
    for (let i = 0; i < count; i++) {
      const number = this.numbers[this.totalGrid.order[i]!]!;
      const pending = number.pending!;
      if (pending.layer === 0) lowerInkTop = Infinity;
      const next = i + 1 < count ? this.numbers[this.totalGrid.order[i + 1]!]!.pending : undefined;
      // 有堆疊時才限制星爆和文字的大小。之後沿用限制，避免名額改變時反覆放大。
      pending.stacked ||= pending.layer > 0 || (next?.layer ?? 0) > 0;
      if (pending.stacked && number.ink) {
        pending.screenScale = Math.min(
          pending.screenScale,
          STACK_MAX_INK_WIDTH * TOTAL_CANVAS_WIDTH / (number.sprite.scale.x * number.ink.width),
          STACK_MAX_INK_HEIGHT * CRITICAL_CANVAS_HEIGHT / (number.sprite.scale.y * number.ink.height),
        );
      }
      lowerInkTop = this.drawTotal(
        ctx, number, pending.screenX, pending.screenY, pending.screenScale, pending.offsetY, lowerInkTop,
      );
    }
    ctx.restore();
  }

  /** 沿用暴擊邊界的由下往上次序，重用累計浮字的查詢緩衝區。 */
  private collectTotalCriticalBounds(): void {
    let count = 0;
    for (const { tier, bounds } of this.numbers) {
      if (!tier || !bounds) continue;
      const top = bounds.y - bounds.height / 2;
      let at = count;
      while (at > 0) {
        const other = this.totalCriticalBounds[at - 1]!;
        if (other.y - other.height / 2 >= top) break;
        this.totalCriticalBounds[at--] = other;
      }
      this.totalCriticalBounds[at] = bounds;
      count++;
    }
    this.totalCriticalCount = count;
  }

  /** 依投影比例將圖集可見筆畫的半高換為畫面像素。 */
  private totalHalfInkHeight(number: DamageNumber, scale: number): number {
    return number.sprite.scale.y * scale * (number.ink?.height ?? CRITICAL_CANVAS_HEIGHT) / (2 * CRITICAL_CANVAS_HEIGHT);
  }

  /** 保留已有暴擊的位置。同格的上層也避開下一層實際繪製的字形。 */
  private drawTotal(
    ctx: CanvasRenderingContext2D, number: DamageNumber, x: number, y: number, scale: number,
    offsetY = 0, lowerInkTop = Infinity,
  ): number {
    const { sprite, surface, ink, pending } = number;
    const width = sprite.scale.x * scale;
    const height = sprite.scale.y * scale;
    const halfInkWidth = width * (ink?.width ?? TOTAL_CANVAS_WIDTH) / (2 * TOTAL_CANVAS_WIDTH);
    const halfInkHeight = this.totalHalfInkHeight(number, scale);
    let centerY = Math.min(y - offsetY, lowerInkTop - TOTAL_STACK_GAP - halfInkHeight);
    for (let i = 0; i < this.totalCriticalCount; i++) {
      const bounds = this.totalCriticalBounds[i]!;
      const top = bounds.y - bounds.height / 2 - CRITICAL_GAP;
      const bottom = bounds.y + bounds.height / 2 + CRITICAL_GAP;
      if (Math.abs(x - bounds.x) < bounds.width / 2 + halfInkWidth + CRITICAL_GAP &&
          centerY + halfInkHeight > top && centerY - halfInkHeight < bottom) {
        centerY = top - halfInkHeight;
      }
    }
    // 只限制底層的畫布上界，避免已到頂端的多層字被擠成同一列。
    if (offsetY === 0) centerY = Math.max(halfInkHeight, centerY);
    if (pending) pending.drawnY = centerY;
    ctx.globalAlpha = sprite.material.opacity;
    ctx.drawImage(surface!.context.canvas, x - width / 2, centerY - height / 2, width, height);
    return centerY - halfInkHeight;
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
    let count = 0;
    for (const { sprite, tier, bounds, surface, ink, pending } of this.numbers) {
      if (!sprite.visible) continue;
      let centerX: number;
      let centerY: number;
      let inkWidth: number;
      let inkHeight: number;
      if (tier && this.criticalOnOverlay) {
        if (!bounds) continue;
        centerX = bounds.x;
        centerY = bounds.y;
        inkWidth = bounds.width;
        inkHeight = bounds.height;
      } else {
        const stacked = this.criticalOnOverlay && pending && pending.hits > 1;
        if (stacked && pending.layer < 0) continue;
        const center = this.projectedTotal;
        if (stacked) {
          center.x = pending.screenX;
          center.y = pending.drawnY;
          center.scale = pending.screenScale;
        }
        const anchor = stacked ? center : project(sprite.position.x, sprite.position.y, sprite.position.z, center);
        if (!anchor) continue;
        centerX = anchor.x;
        centerY = anchor.y;
        inkWidth = (surface && ink ? sprite.scale.x * ink.width / TOTAL_CANVAS_WIDTH : sprite.scale.x) * anchor.scale;
        inkHeight = (surface && ink ? sprite.scale.y * ink.height / CRITICAL_CANVAS_HEIGHT : sprite.scale.y) * anchor.scale;
      }
      if (Math.abs(x - centerX) > (width + inkWidth) / 2) continue;
      const top = centerY - inkHeight / 2 - 2;
      if (top >= y) continue;
      let index = count;
      while (index > 0 && this.noticeTops[index - 1]! < top) {
        this.noticeTops[index] = this.noticeTops[index - 1]!;
        this.noticeBottoms[index] = this.noticeBottoms[index - 1]!;
        index--;
      }
      this.noticeTops[index] = top;
      this.noticeBottoms[index] = centerY + inkHeight / 2 + 2;
      count++;
    }
    for (let i = 0; i < count; i++) {
      if (this.noticeBottoms[i]! > y - height) y = this.noticeTops[i]!;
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

  /** 以原作圖集的透明度和描邊著色，讓相同色票共用貼圖。 */
  private tintedGlyphs(color: string): HTMLCanvasElement | undefined {
    const image = this.atlas?.image;
    if (!image) return undefined;
    const cached = this.glyphs.get(color);
    if (cached) return cached;
    const tinted = document.createElement('canvas');
    tinted.width = image.width;
    tinted.height = image.height;
    const context = tinted.getContext('2d');
    if (!context) return undefined;
    context.drawImage(image, 0, 0);
    context.globalCompositeOperation = 'multiply';
    context.fillStyle = color;
    context.fillRect(0, 0, image.width, image.height);
    context.globalCompositeOperation = 'destination-in';
    context.drawImage(image, 0, 0);
    this.glyphs.set(color, tinted);
    return tinted;
  }

  /** 合成浮字。暴擊另加星爆和階級記號，並以可見尺寸判斷重疊。 */
  private paintNumber(
    context: CanvasRenderingContext2D, amount: string, color: string, markCount: number, tier: number,
    maxScale = CRITICAL_ATLAS_SCALE,
  ): DamageNumberInk {
    const glyphs = this.tintedGlyphs(color);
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
    const scale = Math.min(maxScale, (context.canvas.width - 4) / Math.max(1, width));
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
      this.paintText(context, text, color);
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
        paintCriticalNumberSymbol(context, character.rows, x, y, scale, color, true);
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
    this.seriesTotals.clear();
    this.criticalStarts.length = 0;
    this.totalGrid.begin();
    this.totalCriticalCount = 0;
  }
}
