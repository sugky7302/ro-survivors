import {
  afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, input, output, signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RoGearIconComponent } from '@web/ui/controls';

export const FORGE_SIDES = ['left', 'right'] as const;
export type ForgeSide = typeof FORGE_SIDES[number];

/** 依詞綴順序交錯放左右。左右只是排版，沒有前綴或後綴的意義。 */
export function forgeSide(index: number): ForgeSide {
  return index % 2 === 0 ? FORGE_SIDES[0] : FORGE_SIDES[1];
}

export const FORGE_BADGE_TONES = ['ok', 'warn', 'lock', 'open', 'max'] as const;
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

const ITEM_W = 190;
const ITEM_H = 240;
const PLATE_W = 192;
const GEM = 72;
const SLOT_W = PLATE_W + 10 + GEM;
const SLOT_H = 108;
/** 詞綴剛好兩列時，節點分在裝備卡的上下角，中間可留較窄。 */
const WIDTH_CORNERS = 760;
const WIDTH_ROWS = 800;
const CORNER_HEIGHT = 500;
const ROW = 128;
/** 舞台窄於此寬度時改用直向清單，避免縮小後看不清楚。 */
const LIST_WIDTH = 560;
const TIER_COLORS = ['#8da0c8', '#5aa0e8', '#3fc27a', '#e0b04a', '#e8821c'] as const;
const QUALITY_COLORS = ['#8da0c8', '#2fae6c', '#3a7fd8', '#a84fd8', '#e8821c', '#d23a3a'] as const;

/** 鑄造舞台：裝備在中間，詞綴節點分左右並以曲線連到裝備。窄畫面改列直向清單。純呈現，不含規則。 */
@Component({
  selector: 'ro-blacksmith-forge-stage',
  imports: [NgTemplateOutlet, RoGearIconComponent],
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
  private readonly avail = signal(WIDTH_ROWS);
  private readonly availH = signal(10_000);

  constructor() {
    // 依可用寬度縮小畫布，窄視窗仍能看到完整版面。
    afterNextRender(() => {
      const el = this.host.nativeElement;
      const measure = () => {
        this.avail.set(el.clientWidth || WIDTH_ROWS);
        this.availH.set(el.clientHeight || 10_000);
      };
      measure();
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      inject(DestroyRef).onDestroy(() => observer.disconnect());
    });
  }

  /** 窄舞台改成直向清單，不縮放也不需橫向捲動。 */
  protected readonly list = computed(() => this.avail() < LIST_WIDTH);
  private readonly rows = computed(() => Math.max(1, Math.ceil(this.slots().length / 2)));
  protected readonly width = computed(() => this.rows() === 2 ? WIDTH_CORNERS : WIDTH_ROWS);
  protected readonly height = computed(() => this.rows() === 2 ? CORNER_HEIGHT : Math.max(ITEM_H + 40, this.rows() * ROW + 20));
  protected readonly scale = computed(() => Math.min(1.15, Math.max(0.5,
    Math.min((this.avail() - 32) / this.width(), (this.availH() - 84) / this.height()))));
  protected readonly itemWidth = ITEM_W;
  protected readonly itemHeight = ITEM_H;
  protected readonly color = computed(() => QUALITY_COLORS[this.quality()] ?? QUALITY_COLORS[0]);
  protected readonly fpPips = computed(() => {
    const fp = this.fp();
    return fp ? Array.from({ length: fp.max }, (_, i) => i < fp.value) : [];
  });

  protected readonly placed = computed<readonly PlacedSlot[]>(() => {
    const seen = { left: 0, right: 0 };
    const rows = this.rows();
    const gap = rows === 2 ? this.height() - SLOT_H - 16 : ROW;
    const first = (this.height() - (rows - 1) * gap - SLOT_H) / 2;
    return this.slots().map((slot) => {
      const side = forgeSide(slot.index);
      return { ...slot, side, top: first + seen[side]++ * gap };
    });
  });

  /** 連線由節點出發，匯到裝備卡兩側。兩列時由節點上下緣出發，其餘由內側邊緣出發。 */
  protected readonly paths = computed(() => {
    const width = this.width();
    const mid = this.height() / 2;
    const itemEdge = (width - ITEM_W) / 2;
    const corners = this.rows() === 2;
    return this.placed().map((slot) => {
      const y = slot.top + SLOT_H / 2;
      const x = (value: number) => slot.side === 'left' ? value : width - value;
      if (corners) {
        const from = SLOT_W - GEM / 2;
        const start = y < mid ? y + GEM / 2 + 2 : y - GEM / 2 - 2;
        const end = y < mid ? mid - 45 : mid + 45;
        return `M${x(from)} ${start} C${x(from)} ${end} ${x(from + 20)} ${end} ${x(itemEdge)} ${end}`;
      }
      const end = mid + (y - mid) * 0.3;
      return `M${x(SLOT_W)} ${y} C${x(SLOT_W + 16)} ${y} ${x(itemEdge - 16)} ${end} ${x(itemEdge)} ${end}`;
    });
  });

  /** 取得詞綴階級的代表色。沒有階級時使用一階色。 */
  protected tierColor(tier: number | undefined): string {
    return TIER_COLORS[(tier ?? 1) - 1] ?? TIER_COLORS[0];
  }

  /** 送出選取的節點。需先填前面槽位的節點不可選。 */
  protected choose(slot: StageSlot): void {
    if (slot.kind !== 'wait') this.pick.emit(slot.index);
  }
}
