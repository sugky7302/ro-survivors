import { ChangeDetectionStrategy, Component, ElementRef, effect, inject, input, viewChild } from '@angular/core';
import { AssetManifestService, getSpriteFrameEntry, loadSpriteAsset, resolveManifestSpritePath } from '@web/adapters/assets';

/** 在介面畫布預覽指定精靈，依素材載入狀態更新畫面。 */
@Component({
  selector: 'ro-sprite-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<canvas #preview [width]="width()" [height]="height()" aria-hidden="true"></canvas>',
  styles: 'canvas { display: block; image-rendering: pixelated; }',
})
export class RoSpritePreviewComponent {
  readonly sprite = input.required<string>();
  readonly width = input(56);
  readonly height = input(56);
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('preview');
  private readonly assets = inject(AssetManifestService);

  constructor() {
    effect((cleanup) => {
      const canvas = this.canvas()?.nativeElement;
      const id = this.sprite();
      const width = this.width();
      const height = this.height();
      const base = this.assets.base();
      if (!canvas) return;
      canvas.width = width;
      canvas.height = height;
      let cancelled = false;
      cleanup(() => { cancelled = true; });
      void this.assets.load().then(async (manifest) => {
        const path = resolveManifestSpritePath(manifest, id);
        if (!path || cancelled) return;
        const asset = await loadSpriteAsset(path, 0, base);
        if (cancelled) return;
        const frame = getSpriteFrameEntry(asset.data, 'idle', 0, 0);
        const context = canvas.getContext('2d');
        if (!frame || !context) return;
        const [x, y, w, h] = asset.data.frames[frame[0]];
        if (!w || !h) return;
        const scale = Math.min((width - 4) / w, (height - 4) / h, 2.4);
        const drawWidth = Math.max(1, Math.round(w * scale));
        const drawHeight = Math.max(1, Math.round(h * scale));
        context.imageSmoothingEnabled = false;
        context.drawImage(asset.image, x, y, w, h, Math.round((width - drawWidth) / 2), height - drawHeight - 2, drawWidth, drawHeight);
      }).catch(() => undefined);
    });
  }
}
