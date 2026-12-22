import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@web/adapters/locale';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { expect, it, vi } from 'vitest';
import { ChangelogComponent } from './changelog.component';

useLocaleFixtures();

it('B6 新聞視窗預設開啟最新版本、清除紅點，可切至單機版說明與切換語系並保留已讀', async () => {
  const values = new Map<string, string>();
  TestBed.configureTestingModule({
    providers: [
      {
        provide: LOCAL_STORAGE_PORT,
        useValue: {
          read: (key: string) => values.get(key) ?? null,
          write: (key: string, value: string) => {
            values.set(key, value);
          },
        },
      },
    ],
  });
  const i18n = TestBed.inject(TranslateService);
  const dialog = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value() {
      this.open = true;
    },
  });
  try {
    await i18n.preloadDomains(['title']);
    await i18n.setLocale('es');
    const fixture = TestBed.createComponent(ChangelogComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('.sp-news-btn.fresh')).toBeTruthy();
    root.querySelector<HTMLButtonElement>('.sp-news-btn')!.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(root.querySelector('.news-body h2')?.textContent).toContain('0.5.0');
    });

    // NG 公告排列在原作紀錄之前，預設停在最新的 NG 版本。
    const tabs = root.querySelectorAll<HTMLButtonElement>('#news-tabs button[role="tab"]');
    expect(tabs[0].classList.contains('active')).toBe(true);
    expect([...root.querySelectorAll('.news-series')].map((entry) => entry.textContent?.trim())).toEqual([
      'RO Survivors NG', 'Original',
    ]);
    expect(root.querySelector('.news-body .news-tag')).toBeTruthy();

    const revision = values.get('ro-survivors.news-seen');
    expect(revision).toBeTruthy();
    expect(root.querySelector('.sp-news-btn.fresh')).toBeNull();

    // 切換語系後仍維持對應語系的最新版本
    await i18n.setLocale('zh-TW');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(root.querySelector('.news-body[lang="zh-TW"] h2')?.textContent).toContain('0.5.0');
    });

    const original = root.querySelector<HTMLButtonElement>('#news-tabs button[data-i="5"]')!;
    original.click();
    fixture.detectChanges();
    expect(root.querySelector('.news-body h3')?.textContent).toBe('版本更新內容');
    original.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    fixture.detectChanges();
    expect(root.querySelector('.news-body h2')?.textContent).toContain('1.2.0');

    root.querySelector<HTMLButtonElement>('#news-tabs button[data-i="8"]')!.click();
    fixture.detectChanges();
    expect(root.querySelector('.news-body h2')?.textContent).toBe('開源單機版');

    await i18n.setLocale('ja');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(root.querySelector('.news-body[lang="en"] h2')?.textContent).toBe(
        'Open-source single-player edition',
      );
    });
    expect(values.get('ro-survivors.news-seen')).toBe(revision);
    fixture.destroy();

    const reopened = TestBed.createComponent(ChangelogComponent);
    reopened.detectChanges();
    expect((reopened.nativeElement as HTMLElement).querySelector('.sp-news-btn.fresh')).toBeNull();
  } finally {
    if (dialog) Object.defineProperty(HTMLDialogElement.prototype, 'showModal', dialog);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
  }
});
