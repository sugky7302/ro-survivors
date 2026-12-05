import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@shared/lib/i18n';
import { LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import { expect, it, vi } from 'vitest';
import { ChangelogComponent } from './changelog.component';

it('B6 新聞視窗開啟後清除紅點，切換語系更新發布文件並保留已讀', async () => {
  const values = new Map<string, string>();
  TestBed.configureTestingModule({ providers: [{ provide: LOCAL_STORAGE_PORT, useValue: {
    read: (key: string) => values.get(key) ?? null, write: (key: string, value: string) => { values.set(key, value); },
  } }] });
  const i18n = TestBed.inject(TranslateService);
  const dialog = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value() { this.open = true; } });
  try {
    await i18n.setLocale('es');
    const fixture = TestBed.createComponent(ChangelogComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('.sp-news-btn.fresh')).toBeTruthy();
    root.querySelector<HTMLButtonElement>('.sp-news-btn')!.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(root.querySelector('.news-body h2')?.textContent).toContain('Edición en solitario');
    });
    const revision = values.get('ro-survivors.news-seen');
    expect(revision).toBeTruthy();
    expect(root.querySelector('.sp-news-btn.fresh')).toBeNull();
    await i18n.setLocale('zh-TW');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(root.querySelector('.news-body[lang="zh-TW"] h2')?.textContent).toBe('開源單機版');
    });
    await i18n.setLocale('ja');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(root.querySelector('.news-body[lang="en"] h2')?.textContent).toBe('Open-source single-player edition');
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
