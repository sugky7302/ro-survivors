import {
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { AssetManifestService, drawPetPreview, loadSpriteAsset } from '@web/adapters/assets';

/** 只顯示最後選取的寵物待機影格。 */
@Component({
  selector: 'ro-pet-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<canvas #canvas [width]="size()" [height]="size()" aria-hidden="true"></canvas>',
  styles: 'canvas { display: block; image-rendering: pixelated; }',
})
export class PetPreviewComponent {
  readonly sprite = input.required<string>();
  readonly size = input(64);
  private readonly assets = inject(AssetManifestService);
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');

  /** 切換寵物或離開畫面後，忽略先前的載入結果。 */
  constructor() {
    effect((cleanup) => {
      const canvas = this.canvas()?.nativeElement;
      const id = this.sprite();
      const size = this.size();
      if (!canvas) return;
      let cancelled = false;
      cleanup(() => {
        cancelled = true;
      });
      void this.assets
        .load()
        .then(async (manifest) => {
          const path = manifest.sprites[id];
          if (!path) return;
          const asset = await loadSpriteAsset(path, 0, this.assets.base());
          if (cancelled) return;
          drawPetPreview(canvas, asset, size);
        })
        .catch(() => undefined);
    });
  }
}
