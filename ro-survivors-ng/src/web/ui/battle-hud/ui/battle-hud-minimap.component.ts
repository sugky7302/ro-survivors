import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FIRST_RUN_MODE } from '@web/shared/trial';
import { TranslatePipe } from '@web/adapters/locale';
import type { MinimapView } from '../model/battle-hud.view';

/** 記住小地圖開關的本機儲存鍵。 */
export const MINIMAP_OPEN_KEY = 'ro-survivors:minimap-open';

/** 讀取上次的開關。讀不到或被瀏覽器禁止時預設開啟。 */
function readOpen(): boolean {
  if (FIRST_RUN_MODE) return true;
  try { return globalThis.localStorage?.getItem(MINIMAP_OPEN_KEY) !== '0'; } catch { return true; }
}

/** 原作小地圖縮放表 `hx=[1,2,4]`。 */
const MINIMAP_ZOOMS = [1, 2, 4] as const;

/** 比對影響畫布的資料。標題與格子座標由 Angular 另外更新。 */
function sameMapDrawing(a: MinimapView, b: MinimapView): boolean {
  return a.width === b.width && a.height === b.height && a.imageUrl === b.imageUrl
    && a.playerX === b.playerX && a.playerY === b.playerY
    && a.facingX === b.facingX && a.facingY === b.facingY
    && a.chests.length === b.chests.length && a.dots.length === b.dots.length
    && a.chests.every((chest, i) => chest.x === b.chests[i]!.x && chest.y === b.chests[i]!.y)
    && a.dots.every((dot, i) => dot.x === b.dots[i]!.x && dot.y === b.dots[i]!.y && dot.kind === b.dots[i]!.kind);
}

/** 戰鬥小地圖子元件（對齊原作 `lR` 與 `#minimap`／`#dps-toggle`）。 */
@Component({
  selector: 'battle-hud-minimap',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './battle-hud-minimap.component.css',
  template: `
    @if (!drawerMode() && !open()) {
      <button type="button" id="minimap-open" class="ro-btn small mm-reopen" data-testid="hud-minimap-open"
        [title]="'battle.minimap.open' | translate" [attr.aria-label]="'battle.minimap.open' | translate"
        (click)="setOpen(true)">
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M1 3l4-1.5 6 2 4-1.5v11l-4 1.5-6-2-4 1.5z" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M5 1.5v11M11 3.5v11" stroke="currentColor" stroke-width="1.2"/></svg>
      </button>
    } @else {
    <div id="minimap" class="minimap ro-window" data-testid="hud-minimap">
      <div class="ro-title">
        <span id="minimap-name" data-testid="minimap-name">{{ minimap().areaName }}</span>
        <span id="minimap-coords" data-testid="minimap-coords"> ({{ minimap().coordX }}, {{ minimap().coordY }})</span>
        @if (!drawerMode()) {
        <button type="button" class="mm-close" data-testid="hud-minimap-close"
          [title]="'battle.minimap.close' | translate" [attr.aria-label]="'battle.minimap.close' | translate"
          (click)="setOpen(false)">×</button>
        }
      </div>
      <canvas #minimapCanvas class="mm-canvas"></canvas>
      @if (!drawerMode()) {
      <button type="button" id="dps-toggle" class="ro-btn small" data-testid="hud-dps-toggle"
        [class.on]="dpsOpen()" [attr.aria-pressed]="dpsOpen()"
        [title]="('battle.damage.title' | translate) + ' (K)'"
        [attr.aria-label]="'battle.damage.title' | translate"
        (click)="toggleDps.emit()">
        <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><rect x="2" y="8" width="3" height="6" rx="1"/><rect x="6.5" y="3" width="3" height="11" rx="1"/><rect x="11" y="6" width="3" height="8" rx="1"/></svg>
      </button>
      }
      <div class="mm-zoom" [class.drawer-zoom]="drawerMode()">
        <button type="button" class="ro-btn small" data-zoom="out" [attr.aria-label]="'hud.drawer.zoomOut' | translate" (click)="zoom(-1)">−</button>
        <button type="button" class="ro-btn small" data-zoom="in" [attr.aria-label]="'hud.drawer.zoomIn' | translate" (click)="zoom(1)">+</button>
      </div>
    </div>
    }
  `,
})
export class BattleHudMinimapComponent {
  readonly minimap = input.required<MinimapView>();
  readonly dpsOpen = input<boolean>(false);
  readonly toggleDps = output<void>();

  private readonly minimapCanvas = viewChild<ElementRef<HTMLCanvasElement>>('minimapCanvas');
  protected readonly open = signal(readOpen());
  /** 抽屜掛載時一律顯示地圖，桌面開關的偏好由原有控制項管理。 */
  readonly drawerMode = input(false);
  /** 抽屜卸載後由 HUD 保留縮放級距。 */
  readonly zoomIndex = model(0);
  private readonly minimapImage = new Image();
  private minimapImageUrl = '';
  private lastDrawing?: MinimapView;
  private lastDpr = 0;
  private lastZoom = -1;
  private lastImageReady = false;

  /** 追蹤地圖素材變化並在畫布就緒後繪製。 */
  constructor() {
    effect(() => {
      const mm = this.minimap();
      const canvas = this.minimapCanvas()?.nativeElement;
      if (canvas) {
        if (mm.imageUrl !== this.minimapImageUrl) {
          this.minimapImageUrl = mm.imageUrl;
          if (mm.imageUrl) this.minimapImage.src = mm.imageUrl;
        }
        this.refreshMinimap(canvas, mm);
      }
    });
  }

  /** 開關小地圖並記住選擇。畫布重建後須重畫。 */
  protected setOpen(value: boolean): void {
    this.open.set(value);
    this.lastDrawing = undefined;
    try { if (!FIRST_RUN_MODE) globalThis.localStorage?.setItem(MINIMAP_OPEN_KEY, value ? '1' : '0'); } catch { /* 無法儲存時只影響本次 */ }
  }

  /** 依小地圖可用的縮放級距移動。 */
  protected zoom(delta: number): void {
    this.zoomIndex.set(Math.max(0, Math.min(MINIMAP_ZOOMS.length - 1, this.zoomIndex() + delta)));
    const canvas = this.minimapCanvas()?.nativeElement;
    if (canvas) this.refreshMinimap(canvas, this.minimap());
  }

  /** 略過相同畫面。底圖下載完成、畫布改變大小或玩家轉向時仍須重畫。 */
  private refreshMinimap(canvas: HTMLCanvasElement, mm: MinimapView): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const px = Math.round((canvas.clientWidth || 160) * dpr);
    const ready = !!mm.imageUrl && this.minimapImage.complete && this.minimapImage.naturalWidth > 0;
    if (this.lastDrawing && canvas.width === px && canvas.height === px && this.lastDpr === dpr
      && this.lastZoom === this.zoomIndex() && this.lastImageReady === ready
      && sameMapDrawing(this.lastDrawing, mm)) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (canvas.width !== px || canvas.height !== px) canvas.width = canvas.height = px;
    this.drawMinimap(ctx, mm, px, dpr, ready);
    this.lastDrawing = mm;
    this.lastZoom = this.zoomIndex();
    this.lastDpr = dpr;
    this.lastImageReady = ready;
  }

  /** 在目前縮放範圍繪製底圖、寶箱、怪物標記及玩家方向。 */
  private drawMinimap(
    ctx: CanvasRenderingContext2D, mm: MinimapView, px: number, dpr: number, ready: boolean,
  ): void {
    ctx.clearRect(0, 0, px, px);

    const zoom = MINIMAP_ZOOMS[this.zoomIndex()] ?? 1;
    const view = (Math.min(mm.width, mm.height) || 1) / zoom;
    const tx = Math.max(0, Math.min(mm.playerX - view / 2, mm.width - view));
    const ty = Math.max(0, Math.min(mm.playerY - view / 2, mm.height - view));
    const toX = (x: number): number => ((x - tx) / view) * px;
    const toY = (y: number): number => ((y - ty) / view) * px;

    if (ready) {
      const iw = this.minimapImage.naturalWidth;
      const ih = this.minimapImage.naturalHeight;
      ctx.imageSmoothingEnabled = zoom === 1;
      ctx.drawImage(
        this.minimapImage,
        (tx / mm.width) * iw,
        (ty / mm.height) * ih,
        (view / mm.width) * iw,
        (view / mm.height) * ih,
        0,
        0,
        px,
        px,
      );
    }

    for (const chest of mm.chests) {
      const x = toX(chest.x);
      const y = toY(chest.y);
      const w = 6.5 * dpr;
      const h = 5 * dpr;
      ctx.fillStyle = '#ffc83c';
      ctx.strokeStyle = '#5a3a12';
      ctx.beginPath();
      ctx.rect(x - w / 2, y - h / 2, w, h);
      ctx.fill();
      ctx.stroke();
    }

    ctx.lineWidth = 1.2 * dpr;
    ctx.strokeStyle = '#1d2d57';
    for (const dot of mm.dots) {
      const x = toX(dot.x);
      const y = toY(dot.y);
      const radius = dot.kind === 't3' ? 6 * dpr : 4 * dpr;
      ctx.fillStyle = dot.kind === 'mvp' ? '#ff2a2a' : dot.kind === 'mini' ? '#ff9a2e' : '#b06bff';
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    const px2 = toX(mm.playerX);
    const py = toY(mm.playerY);
    const angle = Math.atan2(mm.facingY, mm.facingX);
    const a = 6 * dpr;
    ctx.save();
    ctx.translate(px2, py);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(a, 0);
    ctx.lineTo(-a * 0.7, -a * 0.65);
    ctx.lineTo(-a * 0.35, 0);
    ctx.lineTo(-a * 0.7, a * 0.65);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#c0182a';
    ctx.lineWidth = 1.5 * dpr;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
