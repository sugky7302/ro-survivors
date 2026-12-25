import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  inject,
  input,
  NgZone,
  viewChild,
} from '@angular/core';
import {
  AssetManifestService, getSpriteFrameEntry, loadSpriteAsset, resolveStageBannerUrl, type SpriteAsset,
} from '@web/adapters/assets';

const groups = [
  [
    { id: 'poring', speed: 25 },
    { id: 'drops', speed: 22 },
    { id: 'poporing', speed: 27 },
    { id: 'lunatic', speed: 34 },
  ],
  [
    { id: 'dragon_fly', speed: 47 },
    { id: 'vocal', speed: 40 },
  ],
];

/** 提供首頁與選角頁共用的入口背景。 */
@Component({
  selector: 'app-entry-backdrop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="sp-bg" [class.static]="staticBackdrop()" [style.backgroundImage]="background"></div>
    <div class="sp-veil"></div>
    @if (!staticBackdrop()) {
      <canvas #walk id="sp-parade" aria-hidden="true"></canvas>
      <canvas #fly id="sp-parade-fly" aria-hidden="true"></canvas>
    }
  `,
  styles: `
    :host,
    .sp-bg,
    .sp-veil,
    canvas {
      position: absolute;
      inset: 0;
      pointer-events: none;
    }
    :host {
      z-index: -1;
      overflow: hidden;
      background: #1d132b;
    }
    .sp-bg {
      background-size: cover;
      background-position: var(--entry-bg-position, 80% center);
      filter: var(--entry-bg-filter, saturate(1.1) brightness(0.78) contrast(1.06));
      inset: -4%;
      animation: drift 38s ease-in-out infinite alternate;
    }
    .sp-bg.static { animation: none; }
    .sp-veil {
      background: var(
        --entry-veil,
        radial-gradient(ellipse 85% 80% at 55% 45%, transparent 55%, rgba(18, 10, 36, 0.6) 100%),
        linear-gradient(180deg, rgba(36, 18, 64, 0.4), transparent 35%, rgba(18, 12, 36, 0.35))
      );
    }
    canvas {
      width: 100%;
      height: 100%;
      image-rendering: pixelated;
    }
    /* 頁面可把地面行進收進底部走道；預設沿用整個背景高度。 */
    #sp-parade {
      top: var(--entry-walk-top, 0%);
      height: calc(100% - var(--entry-walk-top, 0%));
    }
    @keyframes drift {
      from {
        transform: translateX(-1%);
      }
      to {
        transform: translateX(1%);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .sp-bg {
        animation: none;
      }
    }
  `,
})
export class EntryBackdropComponent {
  readonly staticBackdrop = input(false);
  private readonly manifest = inject(AssetManifestService);
  private readonly zone = inject(NgZone);
  private readonly document = inject(DOCUMENT);
  private readonly destroy = inject(DestroyRef);
  private readonly walk = viewChild.required<ElementRef<HTMLCanvasElement>>('walk');
  private readonly fly = viewChild.required<ElementRef<HTMLCanvasElement>>('fly');
  protected readonly background = `url("splash/geffen.jpg"), url("${resolveStageBannerUrl('geffen')}")`;

  /** 啟動標題頁的怪物遊行。靜態背景只顯示既有場景。 */
  constructor() {
    afterNextRender(() => this.zone.runOutsideAngular(() => {
      if (this.staticBackdrop()) return;
      const canvases = [this.walk().nativeElement, this.fly().nativeElement];
      this.destroy.onDestroy(() => {
        for (const canvas of canvases) {
          canvas.width = 0;
          canvas.height = 0;
        }
      });
      void this.start(canvases);
    }));
  }

  private async start(canvases: readonly HTMLCanvasElement[]): Promise<void> {
    const view = this.document.defaultView;
    if (!view) return;
    const reduced = view.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (reduced?.matches) return;
    try {
      const manifest = await this.manifest.load();
      if (this.destroy.destroyed) return;
      const loaded = await Promise.all(
        groups.map((group) =>
          Promise.all(
            group.map(async (entry) => {
              const path = manifest.sprites[entry.id];
              const asset = path
                ? await loadSpriteAsset(path, 0, this.manifest.base()).catch(() => undefined)
                : undefined;
              return { ...entry, asset };
            }),
          ),
        ),
      );
      if (this.destroy.destroyed) return;
      let request = 0;
      const origin = view.performance.now();
      const animate = (now: number) => {
        if (this.destroy.destroyed) return;
        for (const [layer, canvas] of canvases.entries()) {
          const width = canvas.clientWidth;
          const height = canvas.clientHeight;
          if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
          }
          const context = canvas.getContext('2d');
          if (!context) continue;
          context.clearRect(0, 0, width, height);
          context.imageSmoothingEnabled = false;
          if (reduced?.matches) continue;
          const seconds = (now - origin) / 1000;
          for (const [index, sprite] of loaded[layer].entries()) {
            if (!sprite.asset) continue;
            const x = ((seconds * sprite.speed + ((index + 1) * width) / 6) % (width + 96)) - 48;
            const y = layer
              ? height * (0.19 + index * 0.12) + Math.sin(seconds * 1.3) * 12
              : height * (0.76 + index * 0.045);
            this.draw(context, sprite.asset, x, y, seconds);
          }
        }
        request = view.requestAnimationFrame(animate);
      };
      request = view.requestAnimationFrame(animate);
      this.destroy.onDestroy(() => view.cancelAnimationFrame(request));
    } catch {
      // 背景在素材未就緒時仍可呈現。
    }
  }

  private draw(
    context: CanvasRenderingContext2D,
    asset: SpriteAsset,
    x: number,
    y: number,
    seconds: number,
  ): void {
    const delay = asset.data.actions['walk']?.delay ?? 100;
    const frame = getSpriteFrameEntry(asset.data, 'walk', 6, Math.floor((seconds * 1000) / delay));
    if (!frame) return;
    const [sx, sy, width, height, ox = 0, oy = 0] = asset.data.frames[frame[0]];
    const scale = 1.4;
    context.drawImage(
      asset.image,
      sx,
      sy,
      width,
      height,
      x - ox * scale,
      y - oy * scale,
      width * scale,
      height * scale,
    );
  }
}
