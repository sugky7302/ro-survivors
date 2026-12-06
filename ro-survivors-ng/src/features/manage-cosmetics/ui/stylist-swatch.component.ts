import {
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  inject,
  input,
  viewChild,
} from '@angular/core';
import {
  AssetManifestService,
  getSpriteFrameEntry,
  loadSpriteAsset,
  type PalettePartRef,
} from '@shared/lib/assets';

/**
 * 造型師髮色／服裝色縮圖色票（來源：main-B5fPZH1M.js 的 `Nf()`）。
 * 在 30×30 像素畫布中繪製指定色盤列的頭像或身體精靈首幀。
 */
@Component({
  selector: 'ro-stylist-swatch',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<canvas #canvas width="30" height="30" aria-hidden="true"></canvas>',
  styles: ':host, canvas { display: block; width: 30px; height: 30px; image-rendering: pixelated; }',
})
export class StylistSwatchComponent {
  readonly part = input<PalettePartRef | undefined>();
  readonly row = input.required<number>();
  private readonly assets = inject(AssetManifestService);
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');

  constructor() {
    effect((cleanup) => {
      const canvas = this.canvas()?.nativeElement;
      const part = this.part();
      const row = this.row();
      if (!canvas || !part) return;
      let cancelled = false;
      cleanup(() => {
        cancelled = true;
      });
      void loadSpriteAsset(part.json, row, this.assets.base())
        .then((sprite) => {
          if (cancelled) return;
          const context = canvas.getContext('2d');
          if (!context) return;
          const entry = getSpriteFrameEntry(sprite.data, 'idle', 0, 0);
          if (!entry) return;
          const [sx, sy, width, height] = sprite.data.frames[entry[0]];
          if (width <= 0 || height <= 0) return;
          const scale = Math.min(28 / width, 28 / height, 1.5);
          context.clearRect(0, 0, 30, 30);
          context.imageSmoothingEnabled = false;
          context.drawImage(
            sprite.image,
            sx,
            sy,
            width,
            height,
            15 - (width * scale) / 2,
            15 - (height * scale) / 2,
            width * scale,
            height * scale,
          );
        })
        .catch(() => undefined);
    });
  }
}
