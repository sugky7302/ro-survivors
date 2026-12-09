import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@shared/lib/i18n';
import { useLocaleFixtures } from '@shared/lib/i18n/testing';
import { LOCAL_STORAGE_PORT } from '@shared/lib/storage';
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
    await i18n.setLocale('es');
    const fixture = TestBed.createComponent(ChangelogComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('.sp-news-btn.fresh')).toBeTruthy();
    root.querySelector<HTMLButtonElement>('.sp-news-btn')!.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(root.querySelector('.news-body h2')?.textContent).toContain('1.3.0');
    });

    // 預設停在索引 0（單機版 1.3.0 公告），索引 3 為單機版說明
    const tabs = root.querySelectorAll<HTMLButtonElement>('#news-tabs button[role="tab"]');
    expect(tabs[0].classList.contains('active')).toBe(true);
    expect(root.querySelector('.news-body .news-tag')).toBeTruthy();

    const revision = values.get('ro-survivors.news-seen');
    expect(revision).toBeTruthy();
    expect(root.querySelector('.sp-news-btn.fresh')).toBeNull();

    // 切換語系後仍維持對應語系的最新版本
    await i18n.setLocale('zh-TW');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(root.querySelector('.news-body[lang="zh-TW"] h2')?.textContent).toContain('1.3.0');
    });

    // 點擊索引 3 可檢視單機版說明（索引 0、1、2 為單機版 1.3.0、1.2.0 與 1.1.0 公告）
    root.querySelector<HTMLButtonElement>('#news-tabs button[data-i="3"]')!.click();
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
