import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ChangelogComponent } from '@web/ui/read-changelog';
import {
  isLocale,
  localeOptions,
  TranslatePipe,
  TranslateService,
  type Locale,
} from '@web/adapters/locale';

/** 提供標題與選角頁的入口。選角頁另提供設定及返回標題。 */
@Component({
  selector: 'app-entry-toolbar',
  imports: [ChangelogComponent, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.mobile-menu-open]': 'mobile() && menuOpen()',
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'onMobileEscape($event)',
  },
  templateUrl: './entry-toolbar.component.html',
  styleUrl: './entry-toolbar.component.css',
})
export class EntryToolbarComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  readonly wiki = output<void>();
  readonly options = output<void>();
  /** 選角頁啟用額外操作，並沿用選角工具列的收合寬度。 */
  readonly compact = input(false);

  private readonly narrowTitle = this.watchMedia('(max-width: 820px)');
  private readonly narrowCharacters = this.watchMedia('(max-width: 1040px)');
  private readonly tall = this.watchMedia('(min-width: 821px) and (aspect-ratio < 1 / 1)');
  protected readonly mobile = computed(
    () => this.tall() || (this.compact() ? this.narrowCharacters() : this.narrowTitle()),
  );
  protected readonly menuOpen = linkedSignal({ source: this.mobile, computation: () => false });
  protected readonly languagesOpen = signal(false);
  protected readonly news = viewChild(ChangelogComponent);
  private readonly toolsRoot = viewChild.required<ElementRef<HTMLElement>>('toolsRoot');
  private readonly menuButton = viewChild<ElementRef<HTMLButtonElement>>('menuButton');
  private readonly wikiButton = viewChild<ElementRef<HTMLButtonElement>>('wikiButton');
  private readonly languageButton = viewChild<ElementRef<HTMLButtonElement>>('languageButton');
  private readonly languageRows = viewChild<ElementRef<HTMLUListElement>>('languageRows');
  private readonly i18n = inject(TranslateService);
  private readonly langRoot = viewChild<ElementRef<HTMLElement>>('langRoot');
  private readonly langBtn = viewChild<ElementRef<HTMLButtonElement>>('langBtn');
  private readonly langList = viewChild<ElementRef<HTMLUListElement>>('langList');

  protected readonly locale = this.i18n.locale;
  protected readonly locales = localeOptions;
  protected readonly currentLocale = computed(() =>
    this.locales.find(({ id }) => id === this.locale()),
  );
  protected readonly langOpen = linkedSignal({ source: this.mobile, computation: () => false });
  protected readonly error = signal(false);

  /** 開關桌面語言清單，展開時聚焦目前語言。 */
  protected toggleLang(event: MouseEvent): void {
    event.stopPropagation();
    const next = !this.langOpen();
    this.langOpen.set(next);
    if (next) this.focusActiveOption();
  }

  /** 支援桌面語言按鈕的方向鍵與 Escape。 */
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
      this.langBtn()?.nativeElement.focus();
    }
  }

  /** 收起點擊位置以外的入口選單，並讓對話框管理自己的焦點。 */
  protected onDocumentClick(event: MouseEvent): void {
    const target = event.target as Element | null;
    if (
      this.menuOpen() &&
      target &&
      !event.composedPath().includes(this.toolsRoot().nativeElement) &&
      !target.closest?.('dialog')
    ) {
      if (this.mobile()) this.closeMobileMenu();
      else this.menuOpen.set(false);
    }
    if (!this.langOpen()) return;
    if (target && this.langRoot()?.nativeElement.contains(target)) return;
    this.langOpen.set(false);
  }

  /** 用 Escape 收起工具選單並還原焦點。語言清單與原生視窗先處理自己的鍵盤事件。 */
  protected closeMenuFromKeyboard(event: Event): void {
    if (
      this.mobile() ||
      !this.menuOpen() ||
      event.defaultPrevented ||
      (event.target as Element | null)?.closest?.('dialog')
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    this.menuOpen.set(false);
    this.menuButton()?.nativeElement.focus();
  }

  /** 套用語系並將焦點留在語言入口，以便再次切換。 */
  protected async selectLocale(locale: string): Promise<void> {
    this.langOpen.set(false);
    this.langBtn()?.nativeElement.focus();
    if (isLocale(locale)) await this.applyLocale(locale);
  }

  /** 開關行動選單，每次展開時從操作列表開始。 */
  protected toggleMobileMenu(): void {
    if (this.menuOpen()) {
      this.closeMobileMenu();
      return;
    }
    this.languagesOpen.set(false);
    this.menuOpen.set(true);
    afterNextRender(
      () => {
        if (this.menuOpen() && !this.languagesOpen()) this.wikiButton()?.nativeElement.focus();
      },
      { injector: this.injector },
    );
  }

  /** 收起行動選單，讓接續的對話框可將焦點還給入口。 */
  protected closeMobileMenu(): void {
    this.menuOpen.set(false);
    this.menuButton()?.nativeElement.focus({ preventScroll: true });
  }

  /** 即使焦點已移出選單，Escape 仍可關閉選單。原生對話框自行處理 Escape。 */
  protected onMobileEscape(event: Event): void {
    if (
      !this.mobile() ||
      !this.menuOpen() ||
      event.defaultPrevented ||
      (event.target as Element | null)?.closest?.('dialog[open]')
    )
      return;
    event.preventDefault();
    this.closeMobileMenu();
  }

  /** 在同一個面板顯示語言，並聚焦目前使用的語言。 */
  protected showLanguages(): void {
    this.languagesOpen.set(true);
    afterNextRender(
      () => {
        if (!this.menuOpen() || !this.languagesOpen()) return;
        this.languageRows()
          ?.nativeElement.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
          ?.focus();
      },
      { injector: this.injector },
    );
  }

  /** 回到操作列表，並將焦點還給語言入口。 */
  protected showActions(): void {
    this.languagesOpen.set(false);
    afterNextRender(
      () => {
        if (this.menuOpen() && !this.languagesOpen()) this.languageButton()?.nativeElement.focus();
      },
      { injector: this.injector },
    );
  }

  /** 開啟公告，保留既有的已讀狀態與公告視窗。 */
  protected openMobileNews(): void {
    this.closeMobileMenu();
    this.news()?.open();
  }

  /** 套用語系並在原地更新選單。載入失敗時顯示目前語系的錯誤訊息。 */
  protected async applyLocale(locale: Locale): Promise<void> {
    try {
      await this.i18n.setLocale(locale);
      this.error.set(false);
    } catch {
      this.error.set(true);
    }
  }

  /** 追蹤既有版型條件，並隨工具列卸載解除監聽。 */
  private watchMedia(query: string) {
    const media = globalThis.matchMedia?.(query);
    const matches = signal(media?.matches ?? false);
    const update = (event: MediaQueryListEvent) => matches.set(event.matches);
    media?.addEventListener('change', update);
    this.destroyRef.onDestroy(() => media?.removeEventListener('change', update));
    return matches.asReadonly();
  }

  /** 取得桌面清單的選項，以畫面順序支援方向鍵。 */
  private optionElements(): HTMLLIElement[] {
    const list = this.langList()?.nativeElement;
    return list ? Array.from(list.querySelectorAll<HTMLLIElement>('li[role="option"]')) : [];
  }

  /** 在桌面清單建立後將焦點移到目前語言。 */
  private focusActiveOption(): void {
    queueMicrotask(() => {
      const items = this.optionElements();
      const selected = items.find((el) => el.getAttribute('aria-selected') === 'true') ?? items[0];
      selected?.focus();
    });
  }
}
