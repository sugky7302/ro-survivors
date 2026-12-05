import {
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { AssetManifestService, getSpriteFrameEntry, loadSpriteAsset } from '@shared/lib/assets';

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
          const entry = getSpriteFrameEntry(asset.data, 'idle', 0, 0);
          const context = canvas.getContext('2d');
          if (!entry || !context) return;
          const [x, y, width, height] = asset.data.frames[entry[0]];
          if (!width || !height) return;
          const scale = Math.min((size - 4) / width, (size - 4) / height, 2.4);
          context.clearRect(0, 0, size, size);
          context.imageSmoothingEnabled = false;
          context.drawImage(
            asset.image,
            x,
            y,
            width,
            height,
            (size - width * scale) / 2,
            (size - height * scale) / 2,
            width * scale,
            height * scale,
          );
        })
        .catch(() => undefined);
    });
  }
}
