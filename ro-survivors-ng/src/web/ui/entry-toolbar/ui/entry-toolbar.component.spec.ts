import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslateService } from '@web/adapters/locale';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EntryToolbarComponent } from './entry-toolbar.component';

describe('EntryToolbarComponent', () => {
  useLocaleFixtures();
  afterEach(() => vi.unstubAllGlobals());

  /** 使用獨立存檔及語系建立工具列，可選擇模擬選角頁。 */
  async function createSut(initialLocale: 'es' | 'zh-TW' = 'zh-TW', compact = false) {
    const store = new Map<string, string>();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: LOCAL_STORAGE_PORT,
          useValue: {
            keys: () => [...store.keys()],
            read: (k: string) => store.get(k) ?? null,
            write: (k: string, v: string) => store.set(k, v),
            remove: (k: string) => store.delete(k),
          },
        },
      ],
    });
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale(initialLocale);
    await i18n.preloadDomains(['title', 'character']);
    const fixture = TestBed.createComponent(EntryToolbarComponent);
    fixture.componentRef.setInput('compact', compact);
    fixture.detectChanges();
    return { fixture, i18n, root: fixture.nativeElement as HTMLElement };
  }

  /** 模擬工具列正在使用的版型條件，並可觸發換向事件。 */
  function mockMedia(matchingQuery: string) {
    const media = new Map<string, EventTarget & { matches: boolean }>();
    vi.stubGlobal('matchMedia', (query: string) => {
      const list = Object.assign(new EventTarget(), { matches: query === matchingQuery });
      media.set(query, list);
      return list;
    });
    return media;
  }

  it('手機標題頁收合四個入口，關閉後將焦點還給展開按鈕', async () => {
    mockMedia('(max-width: 820px)');
    const { fixture, root } = await createSut();
    const trigger = root.querySelector<HTMLButtonElement>('.mobile-trigger')!;
    const panel = root.querySelector<HTMLElement>('.mobile-panel')!;
    expect(trigger.getAttribute('aria-label')).toBe('選單');
    expect(trigger.getAttribute('aria-controls')).toBe(panel.id);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(panel.inert).toBe(true);
    expect(root.querySelector('.sp-lang-btn')).toBeNull();

    trigger.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(panel.inert).toBe(false);
    expect(panel.querySelectorAll('.mobile-row')).toHaveLength(4);
    expect(panel.querySelector('#talents-btn')?.getAttribute('href')).toBe('/talents');
    expect(panel.querySelector('#news-btn')).toBeTruthy();
    expect(document.activeElement).toBe(panel.querySelector('#wiki-btn'));

    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);

    trigger.click();
    fixture.detectChanges();
    document.body.click();
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);

    trigger.click();
    fixture.detectChanges();
    trigger.click();
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('寬幅直向選角頁保有專屬操作，語言選擇在同一面板更新並可返回', async () => {
    mockMedia('(min-width: 821px) and (aspect-ratio < 1 / 1)');
    const { fixture, i18n, root } = await createSut('zh-TW', true);
    const trigger = root.querySelector<HTMLButtonElement>('.mobile-trigger')!;
    const panel = root.querySelector<HTMLElement>('.mobile-panel')!;
    trigger.click();
    fixture.detectChanges();
    expect(panel.querySelectorAll('.mobile-row')).toHaveLength(6);
    expect(panel.querySelector('#pb-exit')?.getAttribute('href')).toBe('/');
    const options = vi.fn();
    fixture.componentInstance.options.subscribe(options);

    panel.querySelector<HTMLButtonElement>('.mobile-list li:nth-child(4) button')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(root.querySelector('.mobile-panel')).toBe(panel);
    expect(panel.querySelector('h2')?.textContent?.trim()).toBe('語言');
    expect(panel.querySelectorAll('.mobile-row')).toHaveLength(5);
    expect(document.activeElement).toBe(panel.querySelector('[lang="zh-TW"][aria-pressed="true"]'));

    panel.querySelector<HTMLButtonElement>('button[lang="es"]')!.click();
    await vi.waitFor(() => expect(i18n.locale()).toBe('es'));
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-label')).toBe('Menú');
    expect(panel.querySelector('h2')?.textContent?.trim()).toBe('Idioma');
    expect(panel.querySelector('[lang="es"]')?.getAttribute('aria-pressed')).toBe('true');
    expect(panel.querySelectorAll('.mobile-check')).toHaveLength(1);

    panel.querySelector<HTMLButtonElement>('.mobile-back')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(panel.querySelector('h2')?.textContent?.trim()).toBe('Menú');
    expect(document.activeElement?.textContent).toContain('Español');

    panel.querySelector<HTMLButtonElement>('[data-entry-options]')!.click();
    fixture.detectChanges();
    expect(options).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(trigger);
    expect(panel.inert).toBe(true);
  });

  it('切回桌面時重置行動選單，再縮小時從關閉狀態開始', async () => {
    const narrow = '(max-width: 820px)';
    const media = mockMedia(narrow);
    const { fixture, root } = await createSut();
    root.querySelector<HTMLButtonElement>('.mobile-trigger')!.click();
    fixture.detectChanges();

    media.get(narrow)!.dispatchEvent(Object.assign(new Event('change'), { matches: false }));
    fixture.detectChanges();
    expect(root.querySelector('.mobile-trigger')).toBeNull();
    expect(root.querySelectorAll('.sp-top :is(.sp-news-btn, .sp-lang-btn)')).toHaveLength(4);

    media.get(narrow)!.dispatchEvent(Object.assign(new Event('change'), { matches: true }));
    fixture.detectChanges();
    expect(root.querySelector('.mobile-trigger')?.getAttribute('aria-expanded')).toBe('false');
  });

  it('顯示目前語系縮寫，點擊可展開下拉並切換語系，按 Esc 或點外部可關閉', async () => {
    const { fixture, i18n, root } = await createSut('zh-TW');
    const langBtn = root.querySelector<HTMLButtonElement>('.sp-lang-btn')!;
    expect(langBtn.textContent?.trim()).toBe('ZH-TW');
    expect(langBtn.getAttribute('aria-expanded')).toBe('false');
    expect(root.querySelector('.sp-lang-list')).toBeNull();

    // 展開下拉並點選 Español
    langBtn.click();
    fixture.detectChanges();
    expect(langBtn.getAttribute('aria-expanded')).toBe('true');
    const options = root.querySelectorAll<HTMLLIElement>('.sp-lang-list li[role="option"]');
    expect(options).toHaveLength(5);

    root.querySelector<HTMLLIElement>('.sp-lang-list li[data-lang="es"]')!.click();
    await vi.waitFor(() => expect(i18n.locale()).toBe('es'));
    fixture.detectChanges();
    expect(langBtn.textContent?.trim()).toBe('ES');
    expect(root.querySelector('.sp-lang-list')).toBeNull();

    // 鍵盤 ArrowDown 開啟，Esc 關閉
    langBtn.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    fixture.detectChanges();
    const list = root.querySelector<HTMLUListElement>('.sp-lang-list')!;
    expect(list).toBeTruthy();
    list.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(root.querySelector('.sp-lang-list')).toBeNull();

    // 展開後點擊外部關閉
    langBtn.click();
    fixture.detectChanges();
    expect(root.querySelector('.sp-lang-list')).toBeTruthy();
    document.body.click();
    fixture.detectChanges();
    expect(root.querySelector('.sp-lang-list')).toBeNull();

    fixture.destroy();
  });

  it('鍵盤方向鍵與 Enter 可於語系清單內切換語系', async () => {
    const { fixture, i18n, root } = await createSut('es');
    const langBtn = root.querySelector<HTMLButtonElement>('.sp-lang-btn')!;
    langBtn.click();
    fixture.detectChanges();
    await Promise.resolve();

    const list = root.querySelector<HTMLUListElement>('.sp-lang-list')!;
    // 從 es (index 0) 按 ArrowDown 移到 en (index 1) 並按 Enter
    list.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    list.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await vi.waitFor(() => expect(i18n.locale()).toBe('en'));
    fixture.detectChanges();
    expect(langBtn.textContent?.trim()).toBe('EN');
    expect(root.querySelector('.sp-lang-list')).toBeNull();

    fixture.destroy();
  });
});
