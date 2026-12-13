import {
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { AssetManifestService, getSpriteFrameEntry, loadSpriteAsset } from '@web/adapters/assets';
import type { PortraitId } from '../model/portrait';

/** 在角色介面顯示怪物素材的靜態頭像。 */
@Component({
  selector: 'app-monster-portrait',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<canvas #canvas width="64" height="64" aria-hidden="true"></canvas>',
  styles:
    ':host,canvas { display:block; } canvas { width:100%; height:auto; image-rendering:pixelated; }',
})
export class MonsterPortraitComponent {
  readonly monster = input.required<PortraitId>();
  private readonly assets = inject(AssetManifestService);
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');

  constructor() {
    effect((cleanup) => {
      const monster = this.monster();
      const canvas = this.canvas()?.nativeElement;
      if (!canvas) return;
      let cancelled = false;
      cleanup(() => {
        cancelled = true;
      });
      void this.assets
        .load()
        .then(async (manifest) => {
          const path = manifest.sprites[monster];
          if (!path) return;
          const asset = await loadSpriteAsset(path, 0, this.assets.base());
          if (cancelled) return;
          const entry = getSpriteFrameEntry(asset.data, 'idle', 0, 0);
          const context = canvas.getContext('2d');
          if (!context || !entry) return;
          const [sx, sy, width, height] = asset.data.frames[entry[0]];
          context.clearRect(0, 0, 64, 64);
          const scale = Math.min(1.6, 54 / Math.max(width, height));
          context.imageSmoothingEnabled = false;
          context.drawImage(
            asset.image,
            sx,
            sy,
            width,
            height,
            (64 - width * scale) / 2,
            (64 - height * scale) / 2,
            width * scale,
            height * scale,
          );
        })
        .catch(() => undefined);
    });
  }
}
