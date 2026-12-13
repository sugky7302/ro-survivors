import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { TranslatePipe } from '@web/adapters/locale';
import { RoButtonDirective } from '@web/ui/controls';

/** 標題輪播的玩法順序及實際遊戲擷取素材。 */
const SHOWCASE_SLIDES = [
  { id: 'battle', clip: true },
  { id: 'jobs', clip: false },
  { id: 'equipment', clip: false },
  { id: 'boss', clip: true },
  { id: 'pets', clip: false },
  { id: 'tower', clip: false },
] as const;

@Component({
  selector: 'ro-title-showcase',
  imports: [RoButtonDirective, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './title-showcase.component.html',
  styleUrl: './title-showcase.component.css',
})
/** 在標題頁顯示可捲動的玩法展示，依可見狀態管理播放。 */
export class TitleShowcaseComponent {
  readonly ready = input(false);
  protected readonly slides = SHOWCASE_SLIDES;
  protected readonly mediaRoot = 'showcase/v1/';
  protected readonly active = signal(0);
  protected readonly announcement = signal<number | null>(null);
  protected readonly reducedMotion = signal(false);
  protected readonly paused = signal(false);
  protected readonly hovered = signal(false);
  protected readonly focused = signal(false);
  protected readonly pointerDown = signal(false);
  protected readonly visited = signal<ReadonlySet<number>>(new Set([0]));
  protected readonly playing = signal<number | null>(null);
  protected readonly canLoadMedia = computed(() => this.ready() && this.seenInViewport());
  protected readonly canPlayClip = computed(() =>
    this.canLoadMedia() && this.onScreen() && !this.documentHidden() && !this.paused() && !this.reducedMotion());
  private readonly destroy = inject(DestroyRef);
  private readonly track = viewChild.required<ElementRef<HTMLElement>>('track');
  private readonly seenInViewport = signal(false);
  private readonly onScreen = signal(false);
  private readonly documentHidden = signal(false);
  private readonly scrolling = signal(false);
  private pendingAnnouncement: boolean | undefined;

  /** 觀察畫面與系統偏好。標題載入完成後才請求目前展示的素材。 */
  constructor() {
    afterNextRender(() => {
      const element = this.track().nativeElement;
      const doc = element.ownerDocument;
      const view = doc.defaultView;
      if (!view) return;

      const listeners = new AbortController();
      const { signal } = listeners;
      const motion = view.matchMedia?.('(prefers-reduced-motion: reduce)');
      /** 即時同步瀏覽器的動畫偏好。 */
      const syncMotion = () => this.reducedMotion.set(motion?.matches ?? false);
      /** 背景分頁暫停輪播及短片。 */
      const syncVisibility = () => this.documentHidden.set(doc.hidden);
      syncMotion();
      syncVisibility();
      motion?.addEventListener('change', syncMotion, { signal });
      doc.addEventListener('visibilitychange', syncVisibility, { signal });

      let observer: IntersectionObserver | undefined;
      if (view.IntersectionObserver) {
        observer = new view.IntersectionObserver(([entry]) => {
          this.seenInViewport.set(this.seenInViewport() || entry.isIntersecting);
          this.onScreen.set(entry.isIntersecting);
        }, { threshold: 0.15 });
        observer.observe(element);
      } else {
        this.seenInViewport.set(true);
        this.onScreen.set(true);
      }

      let settleTimer: number | undefined;
      const supportsScrollEnd = 'onscrollend' in element;
      element.addEventListener('scroll', () => {
        this.scrolling.set(true);
        if (!supportsScrollEnd) {
          view.clearTimeout(settleTimer);
          settleTimer = view.setTimeout(() => this.commitScroll(), 130);
        }
      }, { passive: true, signal });
      if (supportsScrollEnd) {
        element.addEventListener('scrollend', () => this.commitScroll(), { signal });
      }

      this.destroy.onDestroy(() => {
        view.clearTimeout(settleTimer);
        observer?.disconnect();
        listeners.abort();
      });
    });

    effect((cleanup) => {
      const current = this.active();
      if (!this.canPlayClip() || this.hovered() || this.focused() || this.scrolling() || this.pointerDown()) return;
      const timer = setTimeout(() => this.goTo(current + 1, false), 5000);
      cleanup(() => clearTimeout(timer));
    });
  }

  /** 判定滑鼠或觸控筆是否停在展示上。 */
  protected hover(event: PointerEvent, inside: boolean): void {
    if (event.pointerType !== 'touch') this.hovered.set(inside);
  }

  /** 只有焦點離開整個展示時才恢復自動播放。 */
  protected leaveFocus(event: FocusEvent): void {
    const section = event.currentTarget as HTMLElement;
    this.focused.set(section.contains(event.relatedTarget as Node | null));
  }

  /** 水平手勢交由瀏覽器捲動，按下時暫停輪播。 */
  protected startGesture(): void {
    this.pendingAnnouncement = undefined;
    this.pointerDown.set(true);
  }

  /** 用鍵盤操作捲動區。按鈕沿用瀏覽器的 Enter 與 Space。 */
  protected onTrackKey(event: KeyboardEvent): void {
    const current = this.active();
    const target = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: this.slides.length - 1 };
    if (!Object.hasOwn(target, event.key)) return;
    event.preventDefault();
    this.goTo(target[event.key as keyof typeof target]);
  }

  /** 移至指定玩法。跨首尾或跨多張時直接切換。 */
  protected goTo(index: number, announce = true): void {
    const count = this.slides.length;
    const next = (index + count) % count;
    const current = this.active();
    if (next === current) return;

    const element = this.track().nativeElement;
    const slide = element.children[next] as HTMLElement;
    this.pendingAnnouncement = announce;
    this.select(next);
    const smooth = !this.reducedMotion() && Math.abs(next - current) === 1;
    if (Math.abs(element.scrollLeft - slide.offsetLeft) > 1) {
      element.scrollTo({ left: slide.offsetLeft, behavior: smooth ? 'smooth' : 'instant' });
    } else {
      this.commitScroll(next);
    }
  }

  /** 同步目前畫面與已讀取的靜圖。 */
  private select(index: number): void {
    this.active.set(index);
    this.playing.set(null);
    if (!this.visited().has(index)) this.visited.update((previous) => new Set([...previous, index]));
  }

  /** 捲動結束後依實際停留位置更新圓點和讀屏提示。 */
  private commitScroll(wanted?: number): void {
    const track = this.track().nativeElement;
    /** 量測指定項目與目前停點的距離。 */
    const distance = (index: number) => Math.abs(track.scrollLeft - (track.children[index] as HTMLElement).offsetLeft);
    const index = wanted ?? this.slides.reduce((nearest, _, candidate) =>
      distance(candidate) < distance(nearest) ? candidate : nearest, this.active());
    const changed = index !== this.active();
    if (changed) this.select(index);
    if (this.pendingAnnouncement ?? changed) this.announcement.set(index);
    this.pendingAnnouncement = undefined;
    this.scrolling.set(false);
  }
}
