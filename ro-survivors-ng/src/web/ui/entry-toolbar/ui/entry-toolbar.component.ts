import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ChangelogComponent } from '@web/ui/read-changelog';
import { isLocale, localeOptions, TranslatePipe, TranslateService } from '@web/adapters/locale';

/**
 * 標題頁與角色選擇頁共用的右上工具列（Wiki、天賦、最新消息、語系自訂下拉）。
 * 來源：ro-survivors-frontend-2026-12-02/index.html（#sp-top）與 main-B5fPZH1M.js（XK）。
 */
@Component({
  selector: 'app-entry-toolbar',
  imports: [ChangelogComponent, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'onDocumentClick($event)',
  },
  template: `
    <div #toolsRoot class="entry-tools" [class.compact]="compact()" [class.menu-open]="menuOpen()"
      (keydown.escape)="closeMenuFromKeyboard($event)">
    @if (compact()) {
      <button #menuButton class="sp-news-btn entry-menu" type="button"
        aria-controls="sp-top" [attr.aria-expanded]="menuOpen()"
        (click)="menuOpen.set(!menuOpen())">
        {{ 'character.select.menu' | translate }}
        @if (news()?.unread()) {
          <span class="entry-unread" [attr.aria-label]="'title.news.unread' | translate" role="img"></span>
        }
      </button>
    }
    <nav class="sp-top" id="sp-top" [attr.aria-label]="'global.options' | translate">
      <button type="button" class="sp-news-btn" id="wiki-btn" (click)="wiki.emit()">
        {{ 'global.wiki' | translate }}
      </button>
      <a class="sp-news-btn sp-dl-btn" id="talents-btn" routerLink="/talents">
        {{ 'global.talentCalculator' | translate }}
      </a>
      <app-changelog />
      <div class="sp-lang" id="sp-lang" #langRoot>
        <button
          #langBtn
          type="button"
          class="sp-lang-btn"
          aria-haspopup="listbox"
          [attr.aria-expanded]="langOpen()"
          [attr.aria-label]="'global.language' | translate"
          (click)="toggleLang($event)"
          (keydown)="onLangBtnKeydown($event)"
        >
          <b>{{ locale().toUpperCase() }}</b>
          <i class="sp-caret" aria-hidden="true"></i>
        </button>
        @if (langOpen()) {
          <ul
            #langList
            class="sp-lang-list"
            role="listbox"
            [attr.aria-label]="'global.language' | translate"
            (keydown)="onLangListKeydown($event)"
          >
            @for (option of locales; track option.id) {
              <li
                role="option"
                tabindex="-1"
                [attr.data-lang]="option.id"
                [attr.aria-selected]="option.id === locale()"
                (click)="selectLocale(option.id)"
              >
                <span>{{ option.name }}</span>
                <small>{{ option.id.toUpperCase() }}</small>
              </li>
            }
          </ul>
        }
      </div>
      @if (error()) {
        <small class="sp-lang-err" role="status">{{
          'title.languageChangeFailed' | translate
        }}</small>
      }
      @if (compact()) {
        <div class="entry-aux" id="entry-aux">
          <button type="button" class="sp-news-btn" data-entry-options (click)="options.emit()">{{ 'global.options' | translate }}</button>
          <a class="sp-news-btn" id="pb-exit" routerLink="/" [attr.title]="'character.profile.titlePage' | translate">
            {{ 'character.profile.exit' | translate }}
          </a>
        </div>
      }
    </nav>
    </div>
  `,
  styles: `
    .compact {
      --menu-control: var(--entry-control-size, 44px);
      --menu-font: var(--entry-control-font, var(--fs-lg));
      position: relative;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .compact .sp-top { order: -1; flex-wrap: nowrap; }
    .compact .sp-news-btn,
    .compact .sp-lang-btn,
    .compact app-changelog ::ng-deep #news-btn {
      height: auto;
      min-height: var(--menu-control);
      box-sizing: border-box;
      min-width: var(--menu-control);
      padding: 4px 10px;
      border: 1px solid var(--ro-btn-border);
      border-radius: var(--radius-btn-sm);
      background: linear-gradient(var(--ro-btn-face-top), var(--ro-btn-face-bottom));
      color: var(--ro-btn-ink);
      font-size: var(--menu-font);
      line-height: 1.2;
      box-shadow: none;
      white-space: normal;
    }
    .compact .sp-lang-list li { min-height: var(--menu-control); }
    .entry-unread { display: none; }
    .entry-aux {
      position: absolute;
      top: calc(100% + 4px);
      inset-inline-end: 0;
      display: none;
      min-width: max-content;
      padding: 4px;
      background: var(--ro-surface);
      border: 1px solid var(--ro-line);
      border-radius: var(--radius-btn-sm);
      box-shadow: var(--hud-shadow);
    }
    .menu-open .entry-aux { display: grid; gap: 4px; }
    @media (max-width: 1040px), (min-width: 821px) and (aspect-ratio < 1 / 1) {
      .compact { flex-direction: column; align-items: flex-end; }
      .compact .sp-top { order: 0; display: none; }
      .compact.menu-open .sp-top {
        position: absolute;
        inset-block-start: calc(100% + 4px);
        inset-inline-end: 0;
        z-index: 1;
        display: grid;
        gap: 4px;
        width: max-content;
        max-width: calc(100vw - 24px);
        padding: 4px;
        background: var(--ro-surface);
        border: 1px solid var(--ro-line);
        border-radius: var(--radius-btn-sm);
        box-shadow: var(--hud-shadow);
      }
      .compact app-changelog, .compact .sp-top .sp-news-btn,
      .compact .sp-lang-btn, .compact app-changelog ::ng-deep #news-btn { width: 100%; }
      .compact.menu-open .entry-aux {
        position: static;
        display: grid;
        min-width: 0;
        padding: 4px 0 0;
        border: 0;
        border-top: 1px solid var(--ro-line);
        border-radius: 0;
        box-shadow: none;
      }
      .entry-unread {
        display: inline-block;
        width: max(7px, .55em);
        height: max(7px, .55em);
        margin-inline-start: 4px;
        align-self: flex-start;
        border-radius: 50%;
        background: var(--danger);
      }
    }
    .sp-top {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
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
      text-decoration: none;
    }
    .sp-news-btn:hover {
      background: var(--ro-surface);
    }
    .sp-lang {
      position: relative;
    }
    .sp-lang-btn {
      height: 30px;
      display: flex;
      align-items: center;
      gap: 6px;
      border: 0;
      cursor: pointer;
      font: inherit;
      font-weight: 900;
      font-size: var(--fs-md);
      color: var(--ro-blue-3);
      padding: 0 12px;
      border-radius: 999px;
      background: light-dark(rgb(255 255 255 / 0.9), color-mix(in srgb, var(--ro-surface) 90%, transparent));
      box-shadow: 0 2px 8px rgb(36 65 142 / 0.2);
    }
    .sp-lang-btn:hover {
      background: var(--ro-surface);
    }
    .sp-caret {
      width: 0;
      height: 0;
      border-left: 4px solid transparent;
      border-right: 4px solid transparent;
      border-top: 5px solid var(--ro-blue-2);
      transition: transform 0.15s;
    }
    .sp-lang-btn[aria-expanded='true'] .sp-caret {
      transform: rotate(180deg);
    }
    .sp-lang-list {
      position: absolute;
      top: calc(100% + 6px);
      right: 0;
      z-index: 40;
      min-width: 160px;
      margin: 0;
      padding: 4px;
      list-style: none;
      background: var(--ro-surface);
      border: 1px solid var(--ro-line);
      border-radius: 12px;
      box-shadow: 0 10px 28px rgb(36 65 142 / 0.25);
      max-height: 60vh;
      overflow-y: auto;
    }
    .sp-lang-list li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 6px 10px;
      border-radius: 8px;
      font-weight: 800;
      font-size: var(--fs-md);
      color: var(--ro-text);
      cursor: pointer;
    }
    .sp-lang-list li small {
      font-size: var(--fs-sm);
      font-weight: 900;
      color: var(--ro-muted);
    }
    .sp-lang-list li:hover:not([aria-selected='true']) {
      background: var(--ro-panel-2);
    }

    .sp-lang-list li:focus-visible {
      outline-offset: -2px;
    }
    .sp-lang-list li[aria-selected='true'] {
      color: var(--ro-blue-3);
      background: light-dark(#e3eafa, var(--ro-panel-2));
    }
    .sp-lang-err {
      color: var(--ro-panel);
    }
  `,
})
/** 提供入口頁面共用的導覽與語系選單。 */
export class EntryToolbarComponent {
  readonly wiki = output<void>();
  readonly options = output<void>();
  readonly compact = input(false);
  protected readonly menuOpen = signal(false);
  protected readonly news = viewChild(ChangelogComponent);
  private readonly toolsRoot = viewChild.required<ElementRef<HTMLElement>>('toolsRoot');
  private readonly menuButton = viewChild<ElementRef<HTMLButtonElement>>('menuButton');
  private readonly i18n = inject(TranslateService);
  private readonly langRoot = viewChild.required<ElementRef<HTMLElement>>('langRoot');
  private readonly langBtn = viewChild.required<ElementRef<HTMLButtonElement>>('langBtn');
  private readonly langList = viewChild<ElementRef<HTMLUListElement>>('langList');

  protected readonly locale = this.i18n.locale;
  protected readonly locales = localeOptions;
  protected readonly langOpen = signal(false);
  protected readonly error = signal(false);

  protected toggleLang(event: MouseEvent): void {
    event.stopPropagation();
    const next = !this.langOpen();
    this.langOpen.set(next);
    if (next) this.focusActiveOption();
  }

  protected onLangBtnKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!this.langOpen()) {
        this.langOpen.set(true);
        this.focusActiveOption();
      }
    } else if (event.key === 'Escape' && this.langOpen()) {
      event.preventDefault();
      event.stopPropagation();
      this.langOpen.set(false);
    }
  }

  /** 在語言選項間移動焦點，並讓 Enter 與空白鍵走原本的點擊入口。 */
  protected onLangListKeydown(event: KeyboardEvent): void {
    const items = this.optionElements();
    if (!items.length) return;
    const activeIndex = items.indexOf(document.activeElement as HTMLLIElement);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const delta = event.key === 'ArrowDown' ? 1 : items.length - 1;
      const next = items[(Math.max(0, activeIndex) + delta) % items.length];
      next?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      items[items.length - 1]?.focus();
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      items[activeIndex]?.click();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.langOpen.set(false);
      this.langBtn().nativeElement.focus();
    }
  }

  /** 收起點擊位置以外的入口選單，並讓對話框管理自己的焦點。 */
  protected onDocumentClick(event: MouseEvent): void {
    const target = event.target as Element | null;
    if (this.menuOpen() && target && !this.toolsRoot().nativeElement.contains(target) && !target.closest?.('dialog')) {
      this.menuOpen.set(false);
    }
    if (!this.langOpen()) return;
    if (target && this.langRoot().nativeElement.contains(target)) return;
    this.langOpen.set(false);
  }

  /** 用 Escape 收起工具選單並還原焦點。語言清單與原生視窗先處理自己的鍵盤事件。 */
  protected closeMenuFromKeyboard(event: Event): void {
    if (!this.menuOpen() || event.defaultPrevented || (event.target as Element | null)?.closest?.('dialog')) return;
    event.preventDefault();
    event.stopPropagation();
    this.menuOpen.set(false);
    this.menuButton()?.nativeElement.focus();
  }

  /** 套用語系並將焦點留在語言入口，以便再次切換。 */
  protected async selectLocale(locale: string): Promise<void> {
    this.langOpen.set(false);
    this.langBtn().nativeElement.focus();
    if (!isLocale(locale)) return;
    try {
      await this.i18n.setLocale(locale);
      this.error.set(false);
    } catch {
      this.error.set(true);
    }
  }

  private optionElements(): HTMLLIElement[] {
    const list = this.langList()?.nativeElement;
    return list ? Array.from(list.querySelectorAll<HTMLLIElement>('li[role="option"]')) : [];
  }

  private focusActiveOption(): void {
    queueMicrotask(() => {
      const items = this.optionElements();
      const selected =
        items.find((el) => el.getAttribute('aria-selected') === 'true') ?? items[0];
      selected?.focus();
    });
  }
}
