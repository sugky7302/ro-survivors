import { getSpriteFrameEntry } from '../sprites/paperdoll-layers';
import * as THREE from 'three';
import { type DamageNumberPose, criticalNumberStyle, damageNumberPose, NumberKind, NUMBER_MOTION } from './critical-number-style';
import type { BattleSpriteBatches } from '../sprites/battle-sprite-batches';
import { DamageNumberSpritePool } from './damage-number-sprite-pool';
import { DamageNumberTextures, type DamageNumberInk } from './damage-number-textures';
import { criticalNumberSymbol, paintCriticalNumberSymbol } from './critical-number-glyphs';
import { criticalMonsterHitTier, isDirectMonsterHit } from '../effects/battle-hit-feedback';
import type { BattleEvent, DamageNumberSeries } from '@game/presentation';
import type { AssetManifest } from '../resources/manifest.types';
import type { SpriteAsset } from '../resources/sprite.types';
import type {
  BattleDisplaySettings as PlayerPreferences, BattleRenderServices,
} from '../scene/battle-render-services';

/** 傷害浮字可重用的投影結果。座標與比例皆使用 CSS 像素。 */
export interface ProjectedDamageNumber {
  x: number;
  y: number;
  scale: number;
}

/** 綁定浮字的畫面依賴。各場景分別建立及釋放實例。 */
export function bindBattleDamageNumbers(services: BattleRenderServices) {
  const {
    DEFAULT_PREFERENCES, loadSpriteAsset, resolveManifestIconUrl, resolveManifestSpritePath,
    formatCompactNumber,
  } = services;

  /** 進入傷害浮字層的傷害或治療事件。 */
  type NumberEvent = Extract<BattleEvent, { type: 'damage' | 'heal' }>;

  /** 將命中點投影至目前鏡頭，可重用輸出緩衝區。 */
  type ProjectNumber = (x: number, y: number, z: number, out?: ProjectedDamageNumber) => ProjectedDamageNumber | null;
  /** 本場生效的浮字偏好。 */
  type NumberPreferences = Pick<PlayerPreferences,
    'damageNumbers' | 'damageNumberScale' | 'straightNumbers' | 'fxQuality' | 'numberDisplay' | 'comboSummaryOnly'>;

  /** 一個已排定的數字或星芒。時間單位為毫秒，堆疊距離單位為 CSS 像素。 */
  interface Floating {
    sprite: THREE.Sprite;
    key: string;
    kind: NumberKind;
    at: number;
    replacedAt?: number;
    x: number;
    y: number;
    z: number;
    vx: number;
    offset: number;
    stackHeight: number;
    width: number;
    height: number;
    pose: DamageNumberPose;
    screenX: number;
    screenY: number;
    screenWidth: number;
    screenHeight: number;
  }

  /** 同一施放、同一目標的真實傷害。回音只重播最後一擊，永不加入總傷。 */
  interface Sequence {
    event: Extract<NumberEvent, { type: 'damage' }>;
    count: number;
    sum: number;
    end: number;
    /** 目前顯示的累計黃字。每打一段就換成新的總數。 */
    total?: Floating;
    hit?: Floating | undefined;
    burst?: Floating | undefined;
  }

  const LIMIT = { high: 120, mid: 60, low: 25 } as const;
  // 黃字彈出時比白字大，預留兩者半高與描邊的距離。
  const TOTAL_GAP = 36;
  const START_LIFT = 60;
  const CRITICAL_ATLAS_SCALE = 2.4;
  const BURST_HEIGHT = 58;
  // 星爆圖案的重心在第 30.6 像素。底部補透明空間，讓圖案與數字共用中心及縮放。
  const BURST_BOTTOM_PADDING = 3;
  const TOTAL_COLOR = '#ffe066';

  /** 每個場景獨立計時與持有精靈，暫停或倒轉不保留跨局排程。 */
  class BattleDamageNumbers {
    private readonly numbers: Floating[] = [];
    private readonly sequences = new Map<DamageNumberSeries, Map<number, Sequence>>();
    private readonly anchor: ProjectedDamageNumber = { x: 0, y: 0, scale: 0 };
    private clock = 0;
    private serial = 0;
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
        damageNumberScale: preferences.damageNumberScale ?? this.preferences.damageNumberScale,
        damageNumbers: preferences.damageNumbers ?? this.preferences.damageNumbers,
        straightNumbers: preferences.straightNumbers ?? this.preferences.straightNumbers,
        comboSummaryOnly: preferences.comboSummaryOnly ?? this.preferences.comboSummaryOnly,
        fxQuality: preferences.fxQuality ?? this.preferences.fxQuality,
        numberDisplay: preferences.numberDisplay ?? previousDisplay,
      };
      if (!this.preferences.damageNumbers || this.preferences.numberDisplay !== previousDisplay) this.clearNumbers();
    }

    /** 單次結算按指定段數拆分。真實多擊只在技能明確啟用時按施放和目標統計。 */
    add(event: NumberEvent, color: string, _timestamp: number, elapsedMs = 0, playerX = event.x): void {
      if (this.disposed || !this.preferences.damageNumbers || !(event.amount > 0)) return;
      const direct = isDirectMonsterHit(event);
      const direction = Math.sign(event.x - playerX) || (this.serial % 2 ? -1 : 1);
      const amount = Math.max(1, Math.round(event.amount));
      let sequence: Sequence | undefined;
      if (direct && event.numberSeries && event.numberTargetId !== undefined &&
          (event.sumHits || event.numberSeries.echoesOnDeadTarget)) {
        const series = event.numberSeries;
        let targets = this.sequences.get(series);
        if (!targets) this.sequences.set(series, targets = new Map());
        const previous = targets.get(event.numberTargetId);
        sequence = {
          ...previous,
          event, count: (previous?.count ?? 0) + 1, sum: (previous?.sum ?? 0) + event.amount,
          end: event.numberFinishedAtMs ?? Math.max(elapsedMs, series.endsAtMs),
        };
        targets.set(event.numberTargetId, sequence);
        // 每打一段就以最新總數取代黃字，不等整組打完。
        if (event.sumHits && sequence.count > 1) {
          if (sequence.total) this.discard(sequence.total);
          const total = this.spawn(event, NumberKind.Total, sequence.sum, TOTAL_COLOR, 0, 0, TOTAL_GAP);
          if (total) sequence.total = total;
          else delete sequence.total;
        }
        if (event.sumHits && this.preferences.comboSummaryOnly) return;
      }
      const count = direct && !event.numberSeries && Number.isInteger(event.hitCount)
        ? Math.min(32, event.hitCount!, amount) : 1;
      if (count > 1) {
        const step = count > 6 ? 18 : 24;
        const gap = count > 6 ? 50 : 70;
        const top = (count - 1) * step;
        const limit = LIMIT[this.preferences.fxQuality];
        // 先保留黃字。擁擠時僅省略單段演出，永遠不改變總傷。
        let previous: Floating | undefined;
        if (!this.preferences.comboSummaryOnly && this.numbers.length + count + 1 <= limit) {
          const base = Math.floor(amount / count);
          // 所有段數在同一幀排程，前段必須保留到下一段的預定出場時間。
          for (let i = 0; i < count; i++) {
            const hit = this.spawn(event, NumberKind.Hit, base + Number(i < amount % count), '#ffffff',
              direction, i * gap, i * step, top + TOTAL_GAP);
            if (!hit) continue;
            if (previous) previous.replacedAt = hit.at;
            previous = hit;
          }
        }
        this.spawn(event, NumberKind.Total, amount, TOTAL_COLOR, 0, (count - 1) * gap, top + TOTAL_GAP, top + TOTAL_GAP);
        return;
      }
      let burst: Floating | undefined;
      let hit: Floating | undefined;
      const tier = criticalMonsterHitTier(event);
      if (tier) {
        const vx = direction * (110 + Math.random() * 50);
        burst = this.spawn(event, NumberKind.Burst, amount, '#fff', direction, 0, 0, 0, vx);
        hit = this.spawn(event, NumberKind.Critical, amount, criticalNumberStyle(tier).color, direction, 0, 0, 0, vx);
      } else {
        hit = this.spawn(event, NumberKind.Normal, amount, color, direction);
      }
      if (sequence) this.replaceHit(sequence, hit, burst);
    }

    /** 新段成功建立後才回收同一目標上一段的數字與星芒，累計黃字獨立更新。 */
    private replaceHit(sequence: Sequence, hit?: Floating, burst?: Floating): void {
      if (!hit) {
        if (burst) this.discard(burst);
        return;
      }
      if (sequence.hit) this.discard(sequence.hit);
      if (sequence.burst) this.discard(sequence.burst);
      sequence.hit = hit;
      sequence.burst = burst;
    }

    /** 失去目標的視覺回音沒有新傷害，不能改變黃字的實際總和。 */
    addEcho(series: DamageNumberSeries, targetId: number, elapsedMs: number): void {
      const last = this.sequences.get(series)?.get(targetId);
      if (!last || this.preferences.comboSummaryOnly || elapsedMs > series.endsAtMs + 100) return;
      this.replaceHit(last, this.spawn(last.event, NumberKind.Normal, last.event.amount, '#ffffff', 1));
    }

    /** 依圖層與預定出場時間穩定插入，池中精靈的原始建立順序不參與排序。 */
    private spawn(event: NumberEvent, kind: NumberKind, amount: number, color: string,
      direction: number, delay = 0, offset = 0, stackHeight = 0, velocity?: number): Floating | undefined {
      const motion = NUMBER_MOTION[kind];
      // 陣列已依圖層、出場時間排序。先為整組暴擊預留位置，避免回收一半留下孤立的數字。
      const required = kind === NumberKind.Burst ? 2 : 1;
      const limit = LIMIT[this.preferences.fxQuality];
      while (this.numbers.length + required > limit) {
        const oldest = this.numbers[0]!;
        const priority = kind === NumberKind.Burst ? NUMBER_MOTION.critical.layer : motion.layer;
        if (NUMBER_MOTION[oldest.kind].layer > priority) return;
        this.remove(this.numbers.shift()!);
        if (oldest.kind === NumberKind.Burst) {
          // 星芒與暴擊字的生成順序一致，同時命中時也保留插入順序。
          const index = this.numbers.findIndex(item => item.kind === NumberKind.Critical);
          if (index >= 0) this.remove(this.numbers.splice(index, 1)[0]!);
        }
      }
      const burst = kind === NumberKind.Burst;
      const text = formatCompactNumber(amount, this.preferences.numberDisplay);
      const width = burst ? 68 : Math.max(80, Math.ceil(text.length * 8 * CRITICAL_ATLAS_SCALE + 10));
      const height = burst ? BURST_HEIGHT + (this.burst ? BURST_BOTTOM_PADDING : 0) : 40;
      // 字寬包含素材本身的黑框。星芒保留左右各七像素，短數字至少使用原圖的 55%。
      let burstScale = 1;
      if (burst) {
        let advance = 0;
        for (const char of text) {
          advance += this.numberGlyph(char).width;
        }
        burstScale = Math.max(0.55, (advance + 14) / width) * CRITICAL_ATLAS_SCALE;
      }
      const entry = this.textures.acquire(burst ? '' : text, color, {
        variant: burst ? 'burst' + Boolean(this.burst) : 'digits' + Boolean(this.atlas), width, height,
        paint: ctx => burst ? this.paintBurst(ctx) : this.paintNumber(ctx, text, color),
      });
      if (!entry) return undefined;
      const at = this.clock + delay;
      const sprite = this.sprites.acquire(entry.texture, 19 + motion.layer);
      sprite.visible = false;
      if (!this.criticalOnOverlay) {
        if (this.batches) this.batches.addNumber(sprite);
        else this.scene.add(sprite);
      }
      this.serial++;
      const item: Floating = {
        sprite, key: entry.key, kind, at, x: event.x, y: this.heightAt(event.x, event.y), z: event.y,
        vx: velocity ?? direction * motion.vx * (1 + Math.random()), offset, stackHeight,
        width: width * burstScale, height: height * burstScale,
        pose: { lift: 0, drift: 0, scale: 1, opacity: 0 },
        screenX: 0, screenY: 0, screenWidth: 0, screenHeight: 0,
      };
      let index = this.numbers.length;
      while (index > 0) {
        const previous = this.numbers[index - 1]!;
        const layer = NUMBER_MOTION[previous.kind].layer;
        if (layer < motion.layer || (layer === motion.layer && previous.at <= at)) break;
        index--;
      }
      this.numbers.splice(index, 0, item);
      return item;
    }

    /** 使用實際呈現間隔推進既有浮字，新命中的星芒與數字從同一幀開始播放。 */
    beginFrame(frameMs: number): void {
      this.clock += Math.max(0, frameMs);
    }

    /** 模擬時鐘只判斷真實連擊是否結束，演出使用呈現時鐘。 */
    update(reducedMotion: boolean, cameraMatrix: THREE.Matrix4, elapsedMs = 0,
      focalLengthPx = 0, liftScale = 1 / Math.max(0.5, cameraMatrix.elements[5])): void {
      for (const [series, targets] of this.sequences) {
        for (const [id, sequence] of targets) {
          if (elapsedMs < sequence.end) continue;
          const { event, sum, count } = sequence;
          // 多段的黃字已在每一段更新。只有單段且只顯示總數時，結束才補上白字。
          if (event.sumHits && count === 1 && this.preferences.comboSummaryOnly) {
            this.spawn(event, NumberKind.Normal, sum, '#ffffff', 1);
          }
          targets.delete(id);
        }
        if (!targets.size) this.sequences.delete(series);
      }
      let kept = 0;
      const m = cameraMatrix.elements;
      for (const item of this.numbers) {
        const age = this.clock - item.at;
        const { kind, sprite, pose, x, y, z } = item;
        if (age >= NUMBER_MOTION[kind].life || (item.replacedAt !== undefined && this.clock >= item.replacedAt)) {
          this.remove(item);
          continue;
        }
        this.numbers[kept++] = item;
        if (age < 0) continue;
        damageNumberPose(kind, age, item.vx, this.preferences.straightNumbers, reducedMotion, pose);
        sprite.visible = true;
        sprite.material.opacity = pose.opacity;
        if (this.criticalOnOverlay) continue;
        const depth = (m[12] - x) * m[8] + (m[13] - y) * m[9] + (m[14] - z) * m[10];
        const unit = focalLengthPx && depth > 0 ? depth / focalLengthPx : 1;
        const lift = START_LIFT * liftScale;
        const rise = (item.offset * this.preferences.damageNumberScale + pose.lift) * unit;
        const drift = pose.drift * unit;
        sprite.position.set(x + drift * m[0] + rise * m[4], y + lift + drift * m[1] + rise * m[5],
          z + drift * m[2] + rise * m[6]);
        const scale = this.preferences.damageNumberScale * pose.scale * Math.max(0.01, unit - (focalLengthPx ? lift * m[9] / focalLengthPx : 0));
        sprite.scale.set(item.width * scale, item.height * scale, 1);
        sprite.renderOrder = 19 + NUMBER_MOTION[kind].layer + kept / 1000;
      }
      this.numbers.length = kept;
    }

    /** 以 CSS 像素套用位移，鏡頭縮放不會改變連擊間距。畫面頂部不足時等比例縮短堆疊。 */
    draw(ctx: CanvasRenderingContext2D, width: number, height: number, project: ProjectNumber): void {
      if (!this.criticalOnOverlay || !this.numbers.length) return;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      for (const item of this.numbers) {
        const { sprite, pose } = item;
        if (!sprite.visible) continue;
        item.screenWidth = 0;
        const anchor = project(item.x, item.y + START_LIFT, item.z, this.anchor);
        if (!anchor) continue;
        const scale = this.preferences.damageNumberScale * pose.scale;
        const w = item.width * scale;
        const h = item.height * scale;
        const size = this.preferences.damageNumberScale;
        const stack = item.stackHeight ? Math.min(size, Math.max(0, anchor.y - 60 * size) / item.stackHeight) : size;
        const x = anchor.x + pose.drift;
        const y = anchor.y - pose.lift - item.offset * stack;
        if (x + w / 2 < 0 || x - w / 2 > width || y + h / 2 < 0 || y - h / 2 > height) continue;
        ctx.globalAlpha = pose.opacity;
        ctx.drawImage(sprite.material.map!.image as HTMLCanvasElement, x - w / 2, y - h / 2, w, h);
        item.screenX = x;
        item.screenY = y;
        item.screenWidth = w;
        item.screenHeight = h;
      }
      ctx.restore();
    }

    /** 由下往上避開與施法提示相交的數字。 */
    clearNoticeY(x: number, y: number, width: number, height: number, project: ProjectNumber): number {
      for (const item of this.numbers) {
        if (!item.sprite.visible) continue;
        const anchor = this.criticalOnOverlay ? undefined : project(
          item.sprite.position.x, item.sprite.position.y, item.sprite.position.z, this.anchor);
        const w = anchor ? item.sprite.scale.x * anchor.scale : item.screenWidth;
        const h = anchor ? item.sprite.scale.y * anchor.scale : item.screenHeight;
        const center = anchor?.y ?? item.screenY;
        if (w && Math.abs(x - (anchor?.x ?? item.screenX)) < (width + w) / 2 && center + h / 2 > y - height) {
          y = Math.min(y, center - h / 2 - 2);
        }
      }
      return y;
    }

    /** 釋放已顯示的貼圖，並忽略尚未完成的預載結果。 */
    dispose(): void {
      if (this.disposed) return;
      this.disposed = true;
      this.clearNumbers();
      this.sprites.dispose();
      this.textures.dispose();
      this.glyphs.clear();
      this.atlas = undefined;
      this.burst = undefined;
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

    /** 星芒獨立取樣，素材載入失敗時以紅色放射輪廓替代。 */
    private paintBurst(ctx: CanvasRenderingContext2D): void {
      if (this.burst) {
        ctx.drawImage(this.burst, 0, 0, ctx.canvas.width, BURST_HEIGHT);
      } else if (ctx.beginPath) {
        ctx.beginPath();
        for (let i = 0; i < 24; i++) {
          const theta = Math.PI * i / 12;
          const radius = i % 2 ? 0.48 : 1;
          ctx.lineTo(ctx.canvas.width / 2 * (1 + Math.cos(theta) * radius),
            ctx.canvas.height / 2 * (1 + Math.sin(theta) * radius));
        }
        ctx.closePath();
        ctx.fillStyle = '#df1a24';
        ctx.fill();
      }
    }

    /** 以完整圖框計算字寬，載入前沿用原始圖集的窄字與一般字尺寸。 */
    private numberGlyph(character: string) {
      const rows = criticalNumberSymbol(character);
      if (rows) return { rows, width: rows[0].length + 2, height: 11 };
      const data = this.atlas?.data;
      const entry = data && getSpriteFrameEntry(data, 'a0', 0, Number(character));
      const frame = data && entry ? data.frames[entry[0]] : undefined;
      return { frame, width: frame?.[2] ?? (character === '1' ? 6 : 8), height: frame?.[3] ?? 11 };
    }

    /** 每個數字只畫一次，保留圖集黑框並以完整字寬置中。 */
    private paintNumber(
      context: CanvasRenderingContext2D, amount: string, color: string,
    ): DamageNumberInk {
      const glyphs = this.tintedGlyphs(color);
      const characters = Array.from(amount, character => this.numberGlyph(character));
      const amountWidth = characters.reduce((sum, { width }) => sum + width, 0);
      const scale = CRITICAL_ATLAS_SCALE;
      const centerX = context.canvas.width / 2;
      const centerY = context.canvas.height / 2;
      if (!glyphs || characters.some(character => !character.rows && !character.frame)) {
        this.paintText(context, amount, color);
        return { width: Math.min(context.canvas.width, amount.length * 17 + 4), height: 32 };
      }
      context.imageSmoothingEnabled = false;
      let x = Math.round(centerX - amountWidth * scale / 2);
      for (const character of characters) {
        const { width, height } = character;
        const y = Math.round(centerY - height * scale / 2);
        if ('rows' in character && character.rows) {
          paintCriticalNumberSymbol(context, character.rows, x, y, scale, color, true);
        } else if (character.frame) {
          const [sx, sy] = character.frame;
          context.drawImage(glyphs, sx, sy, width, height, x, y, width * scale, height * scale);
        }
        x += width * scale;
      }
      return { width: amountWidth * scale, height: 11 * scale };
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

    /** 從顯示清單移除一個浮字並釋放精靈。 */
    private discard(item: Floating): void {
      const index = this.numbers.indexOf(item);
      if (index < 0) return;
      this.numbers.splice(index, 1);
      this.remove(item);
    }

    /** 歸還精靈與紋理參照，排程尚未出場也必須回收。 */
    private remove(item: Floating): void {
      this.batches?.remove(item.sprite);
      this.sprites.release(item.sprite);
      this.textures.release(item.key);
    }

    /** 關閉浮字或重播定位時同時清空排程及未結束的真實連擊。 */
    clearNumbers(): void {
      for (const item of this.numbers) this.remove(item);
      this.numbers.length = 0;
      this.sequences.clear();
      this.clock = 0;
    }
  }

  return { BattleDamageNumbers };
}
