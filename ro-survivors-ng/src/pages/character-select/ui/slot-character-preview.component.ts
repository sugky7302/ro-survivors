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
import type { GearInstance } from '@entities/account-stash';
import type { CharacterV1 } from '@entities/character';
import type { WornCosmetics } from '@entities/cosmetics';
import { buildPaperdollLook } from '@features/manage-cosmetics';
import {
  AssetManifestService,
  composePaperdollLayers,
  loadPaperdollEquipment,
  loadSpriteAsset,
} from '@shared/lib/assets';
import type { PaperdollEquipmentAssets, SpriteAsset } from '@shared/lib/assets';

interface LoadedSlotSprite {
  readonly body: SpriteAsset;
  readonly head?: SpriteAsset;
  readonly equipment?: PaperdollEquipmentAssets;
  readonly activePose: 'ready' | 'walk';
  readonly width: number;
  readonly height: number;
  readonly anchorX: number;
  readonly anchorY: number;
}

const SLOT_BASE_WIDTH = 90;
const SLOT_BASE_HEIGHT = 105;
const SLOT_PADDING = 4;
const SLOT_DIRECTION = 0;

/** 依原作 IE() 計算指定動作與方向下，紙娃娃所有圖層的包圍盒，避免頭飾或武器被裁切。 */
export function measurePaperdollBounds(
  body: SpriteAsset,
  head: SpriteAsset | undefined,
  equipment: PaperdollEquipmentAssets | undefined,
  actions: readonly string[],
  direction: number,
): { x0: number; x1: number; y0: number; y1: number } {
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const action of actions) {
    const seqLen = Math.max(1, body.data.actions[action]?.dirs[direction]?.length ?? 1);
    for (let frame = 0; frame < seqLen; frame++) {
      for (const { asset, entry, dx, dy } of composePaperdollLayers(
        body,
        head,
        equipment,
        action,
        direction,
        frame,
      )) {
        const frameRect = asset.data.frames[entry[0]];
        if (!frameRect) continue;
        const [, , w, h, ox = 0, oy = 0] = frameRect;
        if (w <= 0 || h <= 0) continue;
        const left = dx - ox;
        const top = dy - oy;
        if (left < x0) x0 = left;
        if (left + w > x1) x1 = left + w;
        if (top < y0) y0 = top;
        if (top + h > y1) y1 = top + h;
      }
    }
  }
  if (!Number.isFinite(x0)) {
    return { x0: -24, x1: 24, y0: -64, y1: 8 };
  }
  return { x0, x1, y0, y1 };
}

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
      image-rendering: pixelated;
      max-width: 100%;
      max-height: 100%;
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
  private readonly loaded = signal<LoadedSlotSprite | null>(null);
  private readonly deps = computed(() => ({
    character: this.character(),
    inventory: this.inventory(),
    worn: this.worn(),
  }));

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
          const { gender, hair, hairColor, cloth } = character.look;
          const body = manifest.characters.bodies[look.bodyKey]?.[gender];
          const head = manifest.characters.heads[gender]?.[String(hair)];
          if (!body) return;
          const base = this.assets.base();
          const [bodySprite, headSprite, equipment] = await Promise.all([
            loadSpriteAsset(body.json, cloth, base),
            head ? loadSpriteAsset(head.json, hairColor, base).catch(() => undefined) : undefined,
            loadPaperdollEquipment(manifest, look, base).catch(() => undefined),
          ]);
          if (cancelled) return;
          const activePose: 'ready' | 'walk' =
            equipment?.weapon || equipment?.shield ? 'ready' : 'walk';
          const bounds = measurePaperdollBounds(
            bodySprite,
            headSprite,
            equipment,
            ['idle', activePose],
            SLOT_DIRECTION,
          );
          const width = Math.max(
            SLOT_BASE_WIDTH,
            2 * Math.ceil(Math.max(-bounds.x0, bounds.x1)) + SLOT_PADDING * 2,
          );
          const height = Math.max(
            SLOT_BASE_HEIGHT,
            Math.ceil(bounds.y1 - bounds.y0) + SLOT_PADDING * 2,
          );
          this.loaded.set({
            body: bodySprite,
            head: headSprite,
            equipment,
            activePose,
            width,
            height,
            anchorX: width / 2,
            anchorY: height - SLOT_PADDING - bounds.y1,
          });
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

  private draw(sprite: LoadedSlotSprite | null, selected: boolean, frameIndex: number): void {
    const canvas = this.canvas()?.nativeElement;
    if (!canvas) return;
    if (!sprite) {
      const context = canvas.getContext('2d');
      context?.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    if (canvas.width !== sprite.width) canvas.width = sprite.width;
    if (canvas.height !== sprite.height) canvas.height = sprite.height;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, sprite.width, sprite.height);
    context.imageSmoothingEnabled = false;
    const action = selected ? sprite.activePose : 'idle';
    for (const { asset, entry, dx, dy } of composePaperdollLayers(
      sprite.body,
      sprite.head,
      sprite.equipment,
      action,
      SLOT_DIRECTION,
      frameIndex,
    )) {
      const frameRect = asset.data.frames[entry[0]];
      if (!frameRect) continue;
      const [sx, sy, sw, sh, ox = 0, oy = 0] = frameRect;
      if (sw <= 0 || sh <= 0) continue;
      context.drawImage(
        asset.image,
        sx,
        sy,
        sw,
        sh,
        Math.round(sprite.anchorX + dx - ox),
        Math.round(sprite.anchorY + dy - oy),
        sw,
        sh,
      );
    }
  }
}
