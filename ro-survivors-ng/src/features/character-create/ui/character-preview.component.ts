import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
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
import type { CharacterLook } from '@entities/character';
import { AssetManifestService, drawCreationPreview, loadSpriteAsset } from '@shared/lib/assets';
import type { SpriteAsset } from '@shared/lib/assets';

export const PreviewAction = {
  Idle: 'idle',
  Walk: 'walk',
  Ready: 'ready',
  Attack: 'attack',
  Cast: 'cast',
  Sit: 'sit',
} as const;

/** 限制角色預覽可播放的動作，避免引用未載入的動畫。 */
export type PreviewAction = (typeof PreviewAction)[keyof typeof PreviewAction];

/** 在創角表單載入當前職業與外觀，離開時停止預覽動畫。 */
@Component({
  selector: 'app-character-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template:
    '<canvas #canvas [attr.width]="width()" [attr.height]="height()" aria-hidden="true"></canvas>',
  styles:
    ':host,canvas { display:block; max-inline-size:100%; max-block-size:100%; } canvas { image-rendering:pixelated; object-fit:contain; }',
})
export class CharacterPreviewComponent {
  readonly look = input.required<CharacterLook>();
  readonly job = input.required<string>();
  readonly action = input<PreviewAction>('idle');
  readonly direction = input(0);
  readonly width = input(200);
  readonly height = input(230);
  readonly animate = input(false);

  private readonly manifest = inject(AssetManifestService);
  private readonly zone = inject(NgZone);
  private readonly document = inject(DOCUMENT);
  private readonly destroy = inject(DestroyRef);
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly sprite = signal<{ body: SpriteAsset; head?: SpriteAsset } | null>(null);

  /** 取消過期載入，並在畫布就緒後依設定啟動預覽。 */
  constructor() {
    effect((cleanup) => {
      const look = this.look();
      const job = this.job();
      let cancelled = false;
      cleanup(() => {
        cancelled = true;
      });
      void this.manifest
        .load()
        .then(async (manifest) => {
          const body =
            manifest.characters.bodies[job]?.[look.gender] ??
            manifest.characters.bodies['swordsman']?.[look.gender];
          const heads = manifest.characters.heads[look.gender];
          const head = heads[String(look.hair)] ?? Object.values(heads)[0];
          if (!body) return;
          const [bodySprite, headSprite] = await Promise.all([
            loadSpriteAsset(body.json, look.cloth, this.manifest.base()),
            head ? loadSpriteAsset(head.json, look.hairColor, this.manifest.base()) : undefined,
          ]);
          if (!cancelled) this.sprite.set({ body: bodySprite, head: headSprite });
        })
        .catch(() => {
          if (!cancelled) this.sprite.set(null);
        });
    });

    effect(() => {
      const sprite = this.sprite();
      const canvas = this.canvas()?.nativeElement;
      const action = this.action();
      const direction = this.direction();
      if (canvas) drawCreationPreview(canvas, sprite, action, direction, 0);
    });

    afterNextRender(() => {
      if (!this.animate()) return;
      const view = this.document.defaultView;
      if (!view) return;
      this.zone.runOutsideAngular(() => {
        let frame = 0;
        const animate = (now: number) => {
          const canvas = this.canvas()?.nativeElement;
          if (canvas) drawCreationPreview(canvas, this.sprite(), this.action(), this.direction(), now);
          frame = view.requestAnimationFrame(animate);
        };
        frame = view.requestAnimationFrame(animate);
        this.destroy.onDestroy(() => view.cancelAnimationFrame(frame));
      });
    });
  }
}
