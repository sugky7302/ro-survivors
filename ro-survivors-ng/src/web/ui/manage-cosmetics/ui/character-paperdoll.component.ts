import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  inject,
  input,
  NgZone,
  signal,
  viewChild,
} from '@angular/core';
import type { GearInstance, WornCosmetics } from '@game/inventory';
import type { CharacterV1 } from '@game/characters';
import {
  AssetManifestService, drawEquipmentPreview, loadPaperdollEquipment, loadPaperdollBodyAndHead,
  loadSpriteAsset, measurePreview, PaperdollPreviewSurface, type PreviewSprite,
} from '@web/adapters/assets';
import { TranslatePipe } from '@web/adapters/locale';
import { buildPaperdollLook } from '@web/adapters/manage-cosmetics';

/** 顯示裝備或造型視窗選取的角色外觀。 */
@Component({
  selector: 'ro-character-paperdoll',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <canvas
      #canvas
      [style.width.px]="width()"
      [style.height.px]="height()"
      role="img"
      [attr.aria-label]="'global.character' | translate"
    ></canvas>
    @if (failed()) {
      <small role="status">{{ 'npc.stylist.previewFailed' | translate }}</small>
    }
  `,
  styles: `
    :host {
      display: grid;
      justify-items: center;
    }
    canvas {
      display: block;
      max-width: 100%;
      object-fit: contain;
    }
    small {
      color: var(--ro-muted);
    }
  `,
})
export class CharacterPaperdollComponent {
  readonly character = input.required<CharacterV1>();
  readonly inventory = input<readonly GearInstance[]>([]);
  readonly worn = input<WornCosmetics>({});
  readonly direction = input(0);
  readonly width = input(176);
  readonly height = input(220);
  readonly pose = input<'auto' | 'idle'>('auto');
  readonly showShadow = input(false);
  private readonly assets = inject(AssetManifestService);
  private readonly document = inject(DOCUMENT);
  private readonly zone = inject(NgZone);
  private readonly destroy = inject(DestroyRef);
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  private preview?: PaperdollPreviewSurface;
  private frameIndex = 0;
  private readonly sprite = signal<PreviewSprite | null>(null);
  private readonly frame = computed(() => {
    const sprite = this.sprite();
    return sprite && measurePreview(sprite, this.pose() === 'idle' ? 'idle' : undefined);
  });
  protected readonly failed = signal(false);
  private readonly inputs = computed(() => {
    const character = this.character();
    return { character, inventory: this.inventory(), worn: this.worn() };
  });

  /** 切換外觀時停用舊請求，元件銷毀時停止更新影格。 */
  constructor() {
    effect((cleanup) => {
      const { character, inventory, worn } = this.inputs();
      let cancelled = false;
      cleanup(() => {
        cancelled = true;
      });
      this.failed.set(false);
      void this.assets
        .load()
        .then(async (manifest) => {
          const look = buildPaperdollLook(manifest, character, inventory, worn);
          const base = this.assets.base();
          const [parts, equipment] = await Promise.all([
            loadPaperdollBodyAndHead(manifest, look.bodyKey, character.look,
              (path, palette) => loadSpriteAsset(path, palette, base)),
            loadPaperdollEquipment(manifest, look, base).catch(() => undefined),
          ]);
          if (!parts) throw new Error('找不到角色精靈。');
          if (!cancelled) this.sprite.set({ ...parts, equipment });
        })
        .catch(() => {
          if (cancelled) return;
          this.sprite.set(null);
          this.failed.set(true);
        });
    });

    effect(() => {
      this.draw(0);
    });
    afterNextRender(() => {
      const view = this.document.defaultView;
      const canvas = this.canvas()?.nativeElement;
      if (canvas) {
        const preview = new PaperdollPreviewSurface(canvas, () => this.draw(this.frameIndex));
        this.preview = preview;
        this.draw(this.frameIndex);
        this.destroy.onDestroy(() => preview.dispose());
      }
      if (!view || view.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
      let frameIndex = 0;
      const timer = this.zone.runOutsideAngular(() =>
        view.setInterval(() => this.draw(++frameIndex), 120),
      );
      this.destroy.onDestroy(() => view.clearInterval(timer));
    });
  }

  /** 畫布可用時套用目前方向和陰影設定。 */
  private draw(frameIndex: number): void {
    const canvas = this.canvas()?.nativeElement;
    if (!canvas) return;
    this.frameIndex = frameIndex;
    const sprite = this.frame();
    this.preview?.setAppearance(sprite);
    drawEquipmentPreview(canvas, sprite, this.direction(), frameIndex, this.showShadow(), this.preview, this.width(), this.height());
  }
}
