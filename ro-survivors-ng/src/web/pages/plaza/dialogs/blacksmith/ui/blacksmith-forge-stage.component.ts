import {
  afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, input, output, signal,
} from '@angular/core';
import { RoGearIconComponent } from '@web/ui/controls';

export const FORGE_SIDES = ['left', 'right'] as const;
export type ForgeSide = typeof FORGE_SIDES[number];

/** 依詞綴順序交錯放左右。左右只是排版，沒有前綴或後綴的意義。 */
export function forgeSide(index: number): ForgeSide {
  return index % 2 === 0 ? FORGE_SIDES[0] : FORGE_SIDES[1];
}

export const FORGE_BADGE_TONES = ['ok', 'warn', 'lock'] as const;
export type ForgeBadgeTone = typeof FORGE_BADGE_TONES[number];

/** 舞台上的單一節點。階級為空時只顯示寶石符號。 */
export interface StageSlot {
  readonly index: number;
  readonly kind: 'affix' | 'add' | 'wait';
  readonly name?: string;
  readonly value?: string;
  readonly range?: string;
  readonly tier?: number;
  readonly locked?: boolean;
  readonly badge?: { readonly tone: ForgeBadgeTone; readonly text: string };
  readonly hint?: string;
}

interface PlacedSlot extends StageSlot {
  readonly side: ForgeSide;
  readonly top: number;
}

const WIDTH = 920;
const ROW = 140;
const HEAD = 70;
const ITEM_W = 200;
const SLOT_W = 280;
const TIER_COLORS = ['#8da0c8', '#5aa0e8', '#3fc27a', '#e0b04a', '#e8821c'] as const;
const QUALITY_COLORS = ['#8da0c8', '#2fae6c', '#3a7fd8', '#a84fd8', '#e8821c', '#d23a3a'] as const;

/** 鑄造舞台：裝備在中間，詞綴節點分左右並以曲線連到裝備。純呈現，不含規則。 */
@Component({
  selector: 'ro-blacksmith-forge-stage',
  imports: [RoGearIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './blacksmith-forge-stage.component.html',
  styleUrl: './blacksmith-forge-stage.component.css',
})
export class BlacksmithForgeStageComponent {
  readonly slots = input.required<readonly StageSlot[]>();
  readonly selected = input<number | null>(null);
  readonly itemId = input.required<number>();
  readonly quality = input(0);
  readonly itemName = input('');
  readonly itemMeta = input('');
  readonly qualityName = input('');
  readonly caption = input('');
  /** 鍛造點數。沒有 FP 的裝備不傳。 */
  readonly fp = input<{ readonly value: number; readonly max: number } | null>(null);
  readonly pick = output<number>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly avail = signal(WIDTH);
  private readonly availH = signal(10_000);

  constructor() {
    // 依可用寬度縮小畫布，窄視窗仍能看到完整版面。
    afterNextRender(() => {
      const el = this.host.nativeElement;
      const measure = () => {
        this.avail.set(el.clientWidth || WIDTH);
        this.availH.set(el.clientHeight || 10_000);
      };
      measure();
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      inject(DestroyRef).onDestroy(() => observer.disconnect());
    });
  }

  protected readonly scale = computed(() => Math.min(1.4, Math.max(0.5,
    Math.min((this.avail() - 24) / WIDTH, (this.availH() - 80) / this.height()))));
  protected readonly width = WIDTH;
  protected readonly itemWidth = ITEM_W;
  protected readonly itemHeight = 250;
  protected readonly color = computed(() => QUALITY_COLORS[this.quality()] ?? QUALITY_COLORS[0]);
  protected readonly fpPips = computed(() => {
    const fp = this.fp();
    return fp ? Array.from({ length: fp.max }, (_, i) => i < fp.value) : [];
  });

  protected readonly placed = computed<readonly PlacedSlot[]>(() => {
    const seen = { left: 0, right: 0 };
    return this.slots().map((slot) => {
      const side = forgeSide(slot.index);
      return { ...slot, side, top: HEAD + seen[side]++ * ROW };
    });
  });
  protected readonly height = computed(() => HEAD + Math.max(1, Math.ceil(this.slots().length / 2)) * ROW + 12);

  /** 連線由節點寶石邊緣出發，匯到裝備卡兩側。 */
  protected readonly paths = computed(() => {
    const mid = this.height() / 2;
    const gemEdge = SLOT_W;
    const itemEdge = (WIDTH - ITEM_W) / 2;
    return this.placed().map((slot) => {
      const y = slot.top + 40;
      const ya = mid + (y - mid) * 0.3;
      return slot.side === 'left'
        ? `M${gemEdge} ${y} C${gemEdge + 30} ${y} ${itemEdge - 30} ${ya} ${itemEdge} ${ya}`
        : `M${WIDTH - gemEdge} ${y} C${WIDTH - gemEdge - 30} ${y} ${WIDTH - itemEdge + 30} ${ya} ${WIDTH - itemEdge} ${ya}`;
    });
  });

  protected tierColor(tier: number | undefined): string {
    return TIER_COLORS[(tier ?? 1) - 1] ?? TIER_COLORS[0];
  }

  protected choose(slot: StageSlot): void {
    if (slot.kind !== 'wait') this.pick.emit(slot.index);
  }
}
