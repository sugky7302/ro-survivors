import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  effect,
  ElementRef,
  inject,
  input,
  NgZone,
  signal,
  viewChild,
} from '@angular/core';
import type { GearInstance, WornCosmetics } from '@game/inventory';
import type { CharacterV1 } from '@game/characters';
import { buildPaperdollLook } from '@web/adapters/manage-cosmetics';
import {
  AssetManifestService, drawSlotPreview, loadPaperdollEquipment, loadPaperdollBodyAndHead,
  loadSpriteAsset, measurePreview, PaperdollPreviewSurface, type MeasuredPreview,
} from '@web/adapters/assets';

/** 角色選擇欄位預覽：照原作 jA() 面向正面（方向 0），含裝備與外觀圖層，選取時播放待機戰鬥／行走動作。 */
@Component({
  selector: 'app-slot-character-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<canvas #canvas width="90" height="105" aria-hidden="true"></canvas>',
  styles: `
    :host {
      display: flex;
      align-items: flex-end;
      justify-content: center;
      flex: 0 1 auto;
      min-height: 0;
      max-width: 100%;
    }
    canvas {
      display: block;
      max-width: var(--slot-preview-max-width, 100%);
      max-height: 100%;
      aspect-ratio: 90 / 105;
      width: auto;
      height: var(--slot-preview-size, auto);
      object-fit: contain;
    }
  `,
})
export class SlotCharacterPreviewComponent {
  readonly character = input.required<CharacterV1>();
  readonly inventory = input<readonly GearInstance[]>([]);
  readonly worn = input<WornCosmetics>({});
  readonly selected = input(false);

  private readonly assets = inject(AssetManifestService);
  private readonly document = inject(DOCUMENT);
  private readonly zone = inject(NgZone);
  private readonly destroy = inject(DestroyRef);
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  private preview?: PaperdollPreviewSurface;
  private frameIndex = 0;
  private readonly loaded = signal<MeasuredPreview | null>(null);
  private readonly deps = computed(() => ({
    character: this.character(),
    inventory: this.inventory(),
    worn: this.worn(),
  }));

  /** 僅對選取中的角色推進動作，重新載入時捨棄前一筆結果。 */
  constructor() {
    effect((cleanup) => {
      const { character, inventory, worn } = this.deps();
      let cancelled = false;
      cleanup(() => {
        cancelled = true;
      });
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
          if (!cancelled) this.loaded.set(parts ? measurePreview({ ...parts, equipment }) : null);
        })
        .catch(() => {
          if (!cancelled) this.loaded.set(null);
        });
    });

    effect(() => {
      const sprite = this.loaded();
      const selected = this.selected();
      this.draw(sprite, selected, 0);
    });

    afterNextRender(() => {
      const view = this.document.defaultView;
      const canvas = this.canvas()?.nativeElement;
      if (canvas) {
        const preview = new PaperdollPreviewSurface(canvas,
          () => this.draw(this.loaded(), this.selected(), this.frameIndex));
        this.preview = preview;
        this.draw(this.loaded(), this.selected(), this.frameIndex);
        this.destroy.onDestroy(() => preview.dispose());
      }
      if (!view || view.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
      this.zone.runOutsideAngular(() => {
        const start = performance.now();
        let rafId = 0;
        const tick = (now: number) => {
          if (this.selected()) {
            this.draw(this.loaded(), true, Math.floor((now - start) / 110));
          }
          rafId = view.requestAnimationFrame(tick);
        };
        rafId = view.requestAnimationFrame(tick);
        this.destroy.onDestroy(() => view.cancelAnimationFrame(rafId));
      });
    });
  }

  /** 將目前欄位的選取狀態交給預覽繪製器。 */
  private draw(sprite: MeasuredPreview | null, selected: boolean, frameIndex: number): void {
    const canvas = this.canvas()?.nativeElement;
    this.frameIndex = frameIndex;
    this.preview?.setAppearance(sprite);
    if (canvas) drawSlotPreview(canvas, sprite, selected, frameIndex, this.preview);
  }
}
