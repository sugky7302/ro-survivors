import { ChangeDetectionStrategy, Component, ElementRef, effect, inject, input, viewChild } from '@angular/core';
import { AssetManifestService, getSpriteFrameEntry, loadSpriteAsset, resolveManifestSpritePath } from '@web/adapters/assets';

/** 在百科條目中顯示對應的精靈素材。 */
@Component({
  selector: 'ro-wiki-sprite',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<canvas #canvas [width]="width()" [height]="height()" aria-hidden="true"></canvas>',
  styles: 'canvas { display: block; image-rendering: pixelated; }',
})
export class WikiSpriteComponent {
  readonly sprite = input.required<string>();
  readonly width = input(56);
  readonly height = input(56);

  private readonly assets = inject(AssetManifestService);
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');

  constructor() {
    effect((onCleanup) => {
      const canvas = this.canvas()?.nativeElement;
      const sprite = this.sprite();
      const width = this.width();
      const height = this.height();
      const base = this.assets.base();
      if (!canvas) return;

      let cancelled = false;
      onCleanup(() => { cancelled = true; });
      void this.assets.load().then(async (manifest) => {
        const path = resolveManifestSpritePath(manifest, sprite);
        if (!path || cancelled) return;
        const asset = await loadSpriteAsset(path, 0, base);
        if (cancelled) return;

        const context = canvas.getContext('2d');
        const frame = getSpriteFrameEntry(asset.data, 'idle', 0, 0);
        if (!context || !frame) return;
        const [x, y, frameWidth, frameHeight] = asset.data.frames[frame[0]];
        if (!frameWidth || !frameHeight) return;
        const scale = Math.min(width / frameWidth, height / frameHeight, 2.4);
        const drawWidth = Math.round(frameWidth * scale);
        const drawHeight = Math.round(frameHeight * scale);
        context.clearRect(0, 0, width, height);
        context.imageSmoothingEnabled = false;
        context.drawImage(asset.image, x, y, frameWidth, frameHeight,
          Math.round((width - drawWidth) / 2), height - drawHeight, drawWidth, drawHeight);
      }).catch(() => undefined);
    });
  }
}
