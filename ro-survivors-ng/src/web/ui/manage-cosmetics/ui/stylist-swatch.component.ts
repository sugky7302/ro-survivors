import {
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { AssetManifestService, drawPlayerPaletteSwatch, loadSpriteAsset, type PalettePartRef } from '@web/adapters/assets';

/**
 * 造型師髮色／服裝色縮圖色票（來源：main-B5fPZH1M.js 的 `Nf()`）。
 * 在 30×30 像素畫布中繪製指定色盤列的頭像或身體精靈首幀。
 */
@Component({
  selector: 'ro-stylist-swatch',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<canvas #canvas width="30" height="30" aria-hidden="true"></canvas>',
  styles: ':host, canvas { display: block; width: 30px; height: 30px; }',
})
export class StylistSwatchComponent {
  readonly part = input<PalettePartRef | undefined>();
  readonly row = input.required<number>();
  private readonly assets = inject(AssetManifestService);
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');

  /** 素材切換後取消上一個色票請求。 */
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
          drawPlayerPaletteSwatch(canvas, sprite);
        })
        .catch(() => undefined);
    });
  }
}
