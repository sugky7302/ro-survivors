import { RoItemIconDirective } from '../item-icon.directive';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { AssetManifestService, resolveManifestItemIconUrl } from '@web/adapters/assets';

export const GearIconSize = {
  Small: 'small',
  Medium: 'medium',
  Large: 'large',
} as const;

/** 依圖示所在的介面密度選擇預設邊長。 */
export type GearIconSize = (typeof GearIconSize)[keyof typeof GearIconSize];

/** 各介面共用的裝備圖示與品質框。可互動的父元素負責提供無障礙名稱。 */
@Component({
  imports: [RoItemIconDirective],
  selector: 'ro-gear-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.data-quality]': 'quality() ?? 0',
    '[attr.data-size]': 'size()',
    '[attr.aria-hidden]': 'label() ? null : "true"',
    '[attr.role]': 'label() ? "img" : null',
    '[attr.aria-label]': 'label()',
  },
  templateUrl: './gear-icon.component.html',
  styleUrl: './gear-icon.component.css',
})
export class RoGearIconComponent {
  private readonly assets = inject(AssetManifestService);
  private readonly failedUrl = signal<string | null>(null);
  readonly itemId = input.required<number>();
  readonly quality = input<number | null>();
  readonly size = input<GearIconSize>('medium');
  readonly label = input<string>();
  readonly equipped = input(false);
  readonly refine = input(0);
  readonly quantity = input(0);
  readonly locked = input(false);
  readonly fresh = input(false);
  /** 目前職業無法使用時疊上禁止圖示。 */
  readonly blocked = input(false);

  protected readonly url = computed(() => {
    const manifest = this.assets.manifest();
    const id = this.itemId();
    return (manifest && resolveManifestItemIconUrl(manifest, id, this.assets.base()))
      || this.assets.resolveUrl(`items/${id}.png`);
  });
  protected readonly imageUrl = computed(() => this.failedUrl() === this.url() ? null : this.url());

  /** 圖檔無法讀取時顯示裝備編號。更換網址後重新顯示圖片。 */
  protected onImageError(url: string): void {
    this.failedUrl.set(url);
  }
}
