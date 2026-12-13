import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { RoButtonDirective, RoWindowComponent } from '@web/ui/controls';
import { hasUnreadNews, loadNews, markNewsRead, publicationLocale } from '../model/changelog';
import type { ReleaseNote } from '../model/changelog';

@Component({
  selector: 'app-changelog',
  imports: [RoButtonDirective, RoWindowComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      id="news-btn"
      class="sp-news-btn"
      [class.fresh]="unread()"
      (click)="open()"
    >
      {{ 'title.news.title' | translate }}
      @if (unread()) {
        <span class="visually-hidden">{{ 'title.news.unread' | translate }}</span>
      }
    </button>
    <dialog #dialog id="news-popup" [attr.aria-label]="'title.news.title' | translate" (cancel)="close($event)">
      <ro-window class="news-window" [windowTitle]="'title.news.title' | translate" [padded]="false">
        <div class="news-main">
          @if (releases().length) {
            <div
              class="news-tabs"
              id="news-tabs"
              role="tablist"
              [attr.aria-label]="'title.news.title' | translate"
              (keydown)="navigateReleases($event)"
            >
              @for (group of groups(); track group.label) {
                <div class="news-tab-group" role="group" [attr.aria-label]="group.label | translate">
                  <span class="news-series" aria-hidden="true">{{ group.label | translate }}</span>
                  <div class="news-tab-items">
                    @for (note of group.notes; track $index) {
                      @let tabIndex = group.start + $index;
                      <button
                        type="button"
                        role="tab"
                        [id]="'news-body-' + tabIndex"
                        [class.active]="index() === tabIndex"
                        [attr.aria-selected]="index() === tabIndex"
                        aria-controls="news-body"
                        [tabIndex]="index() === tabIndex ? 0 : -1"
                        [attr.data-i]="tabIndex"
                        (click)="selectRelease(tabIndex)"
                      >
                        {{ note.tab }}
                      </button>
                    }
                  </div>
                </div>
              }
            </div>
          }
          <section
            class="news-body"
            id="news-body"
            [attr.role]="entry() ? 'tabpanel' : null"
            [attr.aria-labelledby]="entry() ? 'news-body-' + index() : null"
            #body
            aria-live="polite"
            [attr.lang]="documentLocale()"
          >
            @if (entry(); as note) {
              <h2>{{ note.title }}</h2>
              <div [innerHTML]="note.html"></div>
            } @else {
              <p class="news-empty">
                {{ (loading() ? 'global.loading' : 'title.news.empty') | translate }}
              </p>
            }
          </section>
        </div>
        <div roWindowFooter class="btn-row pad">
          <span class="spacer"></span>
          <button roButton variant="primary" type="button" id="news-close" (click)="close()">
            {{ 'global.close' | translate }}
          </button>
        </div>
      </ro-window>
    </dialog>
  `,
  styles: `
    .sp-news-btn {
      position: relative;
      height: 30px;
      padding: 0 12px;
      border: 0;
      border-radius: 999px;
      cursor: pointer;
      font: inherit;
      font-weight: 900;
      font-size: var(--fs-md);
      color: var(--ro-blue-3);
      background: light-dark(rgb(255 255 255 / 0.9), color-mix(in srgb, var(--ro-surface) 90%, transparent));
      box-shadow: 0 2px 8px rgb(36 65 142 / 0.2);
      display: inline-flex;
      align-items: center;
    }
    .sp-news-btn:hover {
      background: var(--ro-surface);
    }
    .sp-news-btn.fresh::after {
      content: '';
      position: absolute;
      top: -2px;
      right: -2px;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #e8463a;
      border: 2px solid light-dark(#fff, var(--ro-line));
    }
    .visually-hidden {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      clip-path: inset(50%);
      overflow: hidden;
    }
    dialog {
      zoom: var(--ui);
      padding: 0;
      border: 0;
      background: transparent;
      color: var(--ro-text);
      max-width: calc((100vw - 24px) / var(--ui));
    }
    dialog::backdrop {
      background: rgb(15 20 40 / 0.56);
    }
    .news-window {
      width: min(680px, calc((100vw - 24px) / var(--ui)));
      max-height: calc((100dvh - 16px) / var(--ui));
    }
    .news-main {
      flex: 1 1 auto;
      min-height: 0;
      display: flex;
      height: 100%;
    }
    .news-tabs {
      display: flex;
      flex: none;
      gap: 4px;
      scrollbar-width: thin;
      background: var(--ro-panel-2);
    }
    .news-tab-group, .news-tab-items {
      display: flex;
      flex: none;
    }
    .news-tab-group { flex-direction: column; }
    .news-tab-items {
      gap: 4px;
      min-width: 0;
    }
    .news-series {
      padding: 4px 12px;
      font-size: var(--fs-sm);
      font-weight: 900;
      color: var(--ro-blue-3);
      white-space: nowrap;
    }
    .news-tabs button {
      flex: none;
      border: 1px solid transparent;
      cursor: pointer;
      text-align: left;
      font: inherit;
      font-weight: 900;
      font-size: var(--fs-md);
      color: var(--ro-muted);
      background: none;
      white-space: nowrap;
    }
    .news-tabs button:hover:not(.active) {
      color: var(--ro-blue-2);
    }
    .news-tabs button.active {
      color: var(--ro-blue-3);
      background: var(--ro-surface);
      border-color: var(--ro-line);
    }
    .news-body {
      flex: 1 1 auto;
      min-width: 0;
      min-height: 0;
      overflow-y: auto;
      -webkit-overflow-scrolling: touch;
      padding: 4px 20px 18px;
      font-size: var(--fs-lg);
      line-height: 1.5;
      color: var(--ro-text);
      scrollbar-gutter: stable;
      user-select: text;
    }
    .news-body h2 {
      margin: 14px 0 6px;
      padding: 6px 12px;
      border-radius: 10px;
      font-size: var(--fs-xl);
      font-weight: 900;
      color: #fff;
      background: var(--ro-title);
      text-shadow: 1px 1px 0 #1d2d57;
    }
    .news-empty {
      color: var(--ro-muted);
      text-align: center;
      padding: 24px 0;
    }
    :host ::ng-deep .news-body h3 {
      margin: 14px 0 4px;
      font-size: var(--fs-lg);
      font-weight: 900;
      color: var(--ro-blue-2);
    }
    :host ::ng-deep .news-body p {
      margin: 6px 0;
    }
    :host ::ng-deep .news-body ul {
      margin: 4px 0;
      padding-left: 20px;
    }
    :host ::ng-deep .news-body li {
      margin: 4px 0;
    }
    :host ::ng-deep .news-body code {
      font-size: 0.92em;
      padding: 0 4px;
      border-radius: 4px;
      background: var(--ro-panel-2);
    }
    :host ::ng-deep .news-body .news-tag {
      display: inline-block;
      min-width: 64px;
      margin-right: 4px;
      padding: 0 6px;
      border-radius: 4px;
      border: 1px solid;
      font-size: 0.78em;
      font-weight: 900;
      line-height: 1.5;
      text-align: center;
      vertical-align: 1px;
      text-transform: uppercase;
    }
    :host ::ng-deep .news-body .news-tag.tag-new {
      color: light-dark(#2e7d32, var(--success));
      background: light-dark(#e6f4e6, var(--ro-positive-panel));
      border-color: light-dark(#9fd0a1, var(--ro-border));
    }
    :host ::ng-deep .news-body .news-tag.tag-change {
      color: var(--ro-blue-3);
      background: var(--ro-panel-2);
      border-color: var(--ro-blue-1);
    }
    :host ::ng-deep .news-body .news-tag.tag-better {
      color: light-dark(#7b4bb0, var(--ro-blue-3));
      background: light-dark(#f2ebfa, var(--ro-magic-panel));
      border-color: light-dark(#c6aee3, var(--ro-border));
    }
    :host ::ng-deep .news-body .news-tag.tag-fix {
      color: light-dark(#b45a14, #f2cb8d);
      background: light-dark(#fdf0e3, var(--ro-warm-panel));
      border-color: light-dark(#ecbb8c, var(--ro-border));
    }
    :host ::ng-deep .news-body .news-tag.tag-other {
      color: var(--ro-muted);
      background: var(--ro-surface);
      border-color: var(--ro-line);
    }
    :host ::ng-deep .news-window > .ro-body {
      flex: 1 1 auto;
      min-height: 0;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    @media (min-width: 561px) {
      .news-window {
        width: min(900px, calc((100vw - 24px) / var(--ui)));
        height: min(680px, calc((100dvh - 16px) / var(--ui)));
      }
      .news-tabs {
        flex-direction: column;
        width: 140px;
        padding: 10px 0 10px 10px;
        overflow-y: auto;
        overflow-x: hidden;
        border-right: 1px solid var(--ro-line);
        scrollbar-gutter: stable;
      }
      .news-tab-items { flex-direction: column; }
      .news-tab-group + .news-tab-group { margin-top: 8px; }
      .news-tabs button {
        padding: 7px 12px;
        border-right: none;
        border-radius: 9px 0 0 9px;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .news-tabs button.active {
        margin-right: -1px;
      }
    }
    @media (max-width: 560px) {
      .news-window {
        height: min(620px, calc((100dvh - 24px) / var(--ui)));
      }
      .news-main {
        flex-direction: column;
      }
      .news-tabs {
        padding: 8px 12px 0;
        overflow-x: auto;
        border-bottom: 1px solid var(--ro-line);
      }
      .news-tab-group + .news-tab-group { margin-inline-start: 8px; }
      .news-tabs button {
        padding: 6px 14px;
        border-bottom: none;
        border-radius: 9px 9px 0 0;
      }
      .news-tabs button.active {
        margin-bottom: -1px;
      }
      .news-body {
        padding: 2px 12px 14px;
        font-size: var(--fs-md);
      }
    }
  `,
})
/** 顯示可切換版本的更新公告。 */
export class ChangelogComponent {
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly body = viewChild<ElementRef<HTMLElement>>('body');
  private readonly i18n = inject(TranslateService);
  private readonly opened = signal(false);
  private readonly userPicked = signal(false);

  readonly releases = signal<readonly ReleaseNote[]>([]);
  protected readonly unread = signal(hasUnreadNews(this.storage));
  protected readonly loading = signal(false);
  protected readonly index = signal(0);
  protected readonly documentLocale = computed(() => publicationLocale(this.i18n.locale()));
  protected readonly entry = computed(() => this.releases()[this.index()]);
  protected readonly groups = computed(() => {
    const ng = this.releases().filter((note) => note.series === 'ng');
    const original = this.releases().filter((note) => note.series === 'original');
    return [
      { label: 'title.news.ngSeries', start: 0, notes: ng },
      { label: 'title.news.originalSeries', start: ng.length, notes: original },
    ];
  });

  /** 開啟時依語系載入公告。切換語系時保留使用者選定的版本。 */
  constructor() {
    effect((onCleanup) => {
      if (!this.opened()) return;
      const locale = this.documentLocale();
      let cancelled = false;
      this.loading.set(true);
      this.releases.set([]);
      void loadNews(locale)
        .then((releases) => {
          if (cancelled) return;
          this.releases.set(releases);
          if (!this.userPicked() || !releases[this.index()]) {
            this.index.set(0);
          }
        })
        .catch(() => {
          if (!cancelled) this.releases.set([]);
        })
        .finally(() => {
          if (!cancelled) this.loading.set(false);
        });
      onCleanup(() => {
        cancelled = true;
      });
    });
    effect(() => {
      if (this.entry()) this.body()?.nativeElement.scrollTo?.({ top: 0 });
    });
  }

  /** 選取版本，讓索引在切換語系時保留。 */
  protected selectRelease(next: number): void {
    this.userPicked.set(true);
    this.index.set(next);
  }

  /** 以方向鍵在兩組版本間移動，並同步顯示新選取的公告。 */
  protected navigateReleases(event: KeyboardEvent): void {
    const count = this.releases().length;
    if (count === 0) return;
    const key = event.key;
    let next: number;
    if (key === 'Home') next = 0;
    else if (key === 'End') next = count - 1;
    else if (key === 'ArrowLeft' || key === 'ArrowUp') next = (this.index() + count - 1) % count;
    else if (key === 'ArrowRight' || key === 'ArrowDown') next = (this.index() + 1) % count;
    else return;
    event.preventDefault();
    this.selectRelease(next);
    this.dialog().nativeElement.querySelector<HTMLButtonElement>(`[data-i="${next}"]`)?.focus();
  }

  /** 開啟最新公告並記錄已讀版本。 */
  protected open(): void {
    this.userPicked.set(false);
    this.index.set(0);
    this.opened.set(true);
    markNewsRead(this.storage);
    this.unread.set(false);
    this.dialog().nativeElement.showModal();
  }

  /** 關閉對話框並停止當前語系的公告載入。 */
  protected close(event?: Event): void {
    event?.preventDefault();
    this.opened.set(false);
    this.dialog().nativeElement.close();
  }
}
