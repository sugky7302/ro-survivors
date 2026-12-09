/**
 * 標題畫面的「今日更新」預覽（原作 `#sp-today`，`standalone-news.js` 的 `renderSplashRelease`）。
 * 顯示最新一版公告的版本／日期、逐條變更（`[標籤] 內容`），並提供「完整更新紀錄」開啟既有的公告視窗。
 */
import { ChangeDetectionStrategy, Component, computed, inject, viewChild } from '@angular/core';
import { TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { RoButtonDirective } from '@shared/ui';
import { latestNgRelease, publicationLocale } from '../model/changelog';
import { ChangelogComponent } from './changelog.component';

@Component({
  selector: 'ro-splash-news',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoButtonDirective, TranslatePipe, ChangelogComponent],
  template: `
    <section class="ro-window sp-today" id="sp-today" [attr.aria-labelledby]="'sp-today-title'">
      <div class="ro-title sp-today-heading">
        <h2 id="sp-today-title">{{ 'title.news.today' | translate }}</h2>
        @if (release(); as current) {
          <span class="sp-today-meta">{{ meta() }}</span>
        }
      </div>
      <div class="ro-body sp-today-body" [attr.lang]="documentLocale()">
        @if (release(); as current) {
          <ul class="sp-today-list">
            @for (change of current.changes; track $index) {
              <li>
                @if (change.topic) {
                  <strong>{{ change.topic }}</strong>
                }{{ change.text }}
              </li>
            }
          </ul>
        } @else {
          <p class="sp-today-state" role="status">
            {{ 'title.news.unavailable' | translate }}
          </p>
        }
      </div>
      <div class="sp-today-actions">
        <button roButton type="button" id="sp-today-more" (click)="openHistory()">
          {{ 'title.news.history' | translate }}
        </button>
      </div>
    </section>
    <app-changelog [hideButton]="true" />
  `,
  styles: `
    /* 照原作 standalone-splash.css（215 行版本）的 #sp-today 區塊。 */
    :host { display: block; width: 100%; }
    .sp-today {
      position: relative;
      z-index: 3;
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
      width: min(100%, 640px);
      zoom: var(--sp-news-zoom, 1);
      min-width: 0;
      color: var(--ro-text);
    }
    .sp-today-heading {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 8px;
      padding: 10px 14px;
      color: var(--ro-blue-3);
      background: linear-gradient(#e4ecff, #bdcff2);
      text-shadow: none;
    }
    .sp-today-heading::before {
      flex: none;
      margin-right: 0;
      background: var(--ro-blue-2);
      box-shadow: none;
    }
    #sp-today-title {
      flex: 1;
      margin: 0;
      font-size: var(--fs-xl);
      font-weight: 900;
      line-height: 1.3;
      white-space: nowrap;
    }
    .sp-today-meta {
      min-width: 0;
      max-width: 100%;
      margin-left: auto;
      font-size: var(--fs-md);
      font-weight: 800;
      line-height: 1.5;
      overflow-wrap: anywhere;
    }
    .sp-today-body {
      box-sizing: border-box;
      height: var(--sp-news-body-height, 216px);
      padding: 14px 16px;
      overflow-y: auto;
      scrollbar-gutter: stable;
      color: var(--ro-text);
      font-size: var(--fs-lg);
      line-height: 1.6;
      touch-action: pan-y;
    }
    .sp-today-state { margin: 0; color: var(--ro-blue-3); }
    .sp-today-list {
      margin: 0;
      padding-left: 20px;
      overflow-wrap: anywhere;
    }
    .sp-today-list li + li { margin-top: 8px; }
    .sp-today-list strong { color: var(--ro-blue-3); font-weight: 900; }
    .sp-today-actions {
      display: flex;
      justify-content: flex-end;
      padding: 8px 12px 10px;
      border-top: 1px solid var(--ro-line);
      background: var(--ro-panel-2);
    }
    #sp-today-more { min-height: 44px; margin: 0; font-size: var(--fs-lg); }
    #sp-today-more:focus-visible,
    .sp-today-body:focus-visible {
      outline: 3px solid var(--ro-blue-2);
      outline-offset: -3px;
    }
    @media (max-height: 800px) {
      .sp-today-body { height: var(--sp-news-body-height, 208px); }
    }
    @media (max-height: 560px) {
      .sp-today-body { height: var(--sp-news-body-height, 160px); }
    }
  `,
})
/** 顯示標題頁的最新更新預覽。 */
export class SplashNewsComponent {
  private readonly i18n = inject(TranslateService);
  private readonly newsRef = viewChild.required(ChangelogComponent);

  /** 開啟完整消息，先顯示最新 NG 公告。 */
  protected openHistory(): void {
    this.newsRef().open();
  }
  /** 依目前語系重新讀取最新公告，切換語言後立即更新「今日更新」內容。 */
  protected readonly documentLocale = computed(() => publicationLocale(this.i18n.locale()));
  protected readonly release = computed(() => latestNgRelease(this.i18n.locale()));
  protected readonly meta = computed(() => {
    const current = this.release();
    return current ? `${current.version} — ${current.date}` : '';
  });

}
