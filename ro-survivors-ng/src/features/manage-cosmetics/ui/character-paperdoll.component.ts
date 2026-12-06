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
import type { GearInstance } from '@entities/account-stash';
import type { CharacterV1 } from '@entities/character';
import type { WornCosmetics } from '@entities/cosmetics';
import {
  AssetManifestService,
  composePaperdollLayers,
  loadPaperdollEquipment,
  loadSpriteAsset,
  measurePaperdollBounds,
} from '@shared/lib/assets';
import type { PaperdollEquipmentAssets, SpriteAsset } from '@shared/lib/assets';
import { TranslatePipe } from '@shared/lib/i18n';
import { buildPaperdollLook, previewPose } from '../model/paperdoll-appearance';

interface PaperdollFrame {
  readonly body: SpriteAsset;
  readonly head?: SpriteAsset;
  readonly equipment?: PaperdollEquipmentAssets;
  readonly bounds: { x0: number; x1: number; y0: number; y1: number };
}

@Component({
  selector: 'ro-character-paperdoll',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <canvas
      #canvas
      [width]="width()"
      [height]="height()"
      role="img"
      [attr.aria-label]="'Personaje' | translate"
    ></canvas>
    @if (failed()) {
      <small role="status">{{ 'No se pudo cargar la vista previa.' | translate }}</small>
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
      height: auto;
      image-rendering: pixelated;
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
  private readonly frame = signal<PaperdollFrame | null>(null);
  protected readonly failed = signal(false);
  private readonly inputs = computed(() => {
    const character = this.character();
    return { character, inventory: this.inventory(), worn: this.worn() };
  });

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
          const { hair, hairColor, cloth, gender } = character.look;
          const body = manifest.characters.bodies[look.bodyKey]?.[gender];
          const head = manifest.characters.heads[gender]?.[hair];
          if (!body) throw new Error('找不到角色精靈。');
          const base = this.assets.base();
          const [bodySprite, headSprite, equipment] = await Promise.all([
            loadSpriteAsset(body.json, cloth, base),
            head ? loadSpriteAsset(head.json, hairColor, base).catch(() => undefined) : undefined,
            loadPaperdollEquipment(manifest, look, base).catch(() => undefined),
          ]);
          if (!cancelled) {
            const resolvedPose = this.pose() === 'idle' ? 'idle' : previewPose(equipment);
            this.frame.set({
              body: bodySprite,
              head: headSprite,
              equipment,
              bounds: measurePaperdollBounds(bodySprite, headSprite, equipment, ['idle', resolvedPose], 0),
            });
          }
        })
        .catch(() => {
          if (cancelled) return;
          this.frame.set(null);
          this.failed.set(true);
        });
    });

    effect(() => this.draw(0));
    afterNextRender(() => {
      const view = this.document.defaultView;
      if (!view || view.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
      let frameIndex = 0;
      const timer = this.zone.runOutsideAngular(() =>
        view.setInterval(() => this.draw(++frameIndex), 120),
      );
      this.destroy.onDestroy(() => view.clearInterval(timer));
    });
  }

  private draw(frameIndex: number): void {
    const frame = this.frame();
    const canvas = this.canvas()?.nativeElement;
    const direction = this.direction();
    const width = this.width();
    const height = this.height();
    if (!canvas) return;
    if (!frame) {
      canvas.width = width;
      return;
    }
    const context = canvas.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, width, height);
    context.imageSmoothingEnabled = false;
    const { bounds } = frame;
    const padTop = 10;
    const padBottom = this.showShadow() ? 24 : 12;
    const padX = 12;
    const contentWidth = Math.max(80, Math.max(-bounds.x0, bounds.x1) * 2);
    const contentHeight = Math.max(92, bounds.y1 - bounds.y0);
    const usableW = Math.max(1, width - padX);
    const usableH = Math.max(1, height - padTop - padBottom);
    const scale = Math.min(usableW / contentWidth, usableH / contentHeight, 2.15);
    const anchorX = width / 2;
    const anchorY = Math.max(padTop - bounds.y0 * scale, height - padBottom - bounds.y1 * scale);
    if (this.showShadow()) {
      context.fillStyle = 'rgba(0, 0, 0, 0.25)';
      context.beginPath();
      context.ellipse(anchorX, anchorY, 34, 11, 0, 0, Math.PI * 2);
      context.fill();
    }
    const action = this.pose() === 'idle' ? 'idle' : previewPose(frame.equipment);
    for (const { asset, entry, dx, dy } of composePaperdollLayers(
      frame.body,
      frame.head,
      frame.equipment,
      action,
      direction,
      frameIndex,
    )) {
      const [sx, sy, sw, sh, ox = 0, oy = 0] = asset.data.frames[entry[0]];
      if (sw <= 0 || sh <= 0) continue;
      context.drawImage(
        asset.image,
        sx,
        sy,
        sw,
        sh,
        Math.round(anchorX + (dx - ox) * scale),
        Math.round(anchorY + (dy - oy) * scale),
        sw * scale,
        sh * scale,
      );
    }
  }
}
