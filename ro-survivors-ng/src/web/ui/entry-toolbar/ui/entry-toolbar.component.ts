import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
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
    </nav>
  `,
  styles: `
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

  protected onDocumentClick(event: MouseEvent): void {
    if (!this.langOpen()) return;
    const target = event.target as Node | null;
    if (target && this.langRoot().nativeElement.contains(target)) return;
    this.langOpen.set(false);
  }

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
