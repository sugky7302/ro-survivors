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

/** 依角色外觀選項呈現可選取的調色盤色樣。 */
@Component({
  selector: 'app-palette-swatch',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<canvas #canvas width="30" height="30" aria-hidden="true"></canvas>',
  styles: ':host,canvas { display:block; width:30px; height:30px; }',
})
export class PaletteSwatchComponent {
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
